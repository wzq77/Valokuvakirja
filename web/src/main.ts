// Valokuvakirja selaimessa – vaihe 3a: kuvien tuonti ja tallennus, kuvalista.
import { paginate } from "../../src/core/pages.js";
import { specFromSettings } from "../../src/core/spec.js";
import type { Book, Photo } from "../../src/core/types.js";
import { clearAll, emptyBook, getImage, loadBook, persist, putImage, saveBook, usage } from "./db.js";
import { defaultHomeCountry } from "./geo.js";
import { t } from "./i18n.js";
import { importFile, isImageFile, uniqueId } from "./importer.js";

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;

let book: Book;
const homeCountry = defaultHomeCountry();
const thumbUrls = new Map<string, string>(); // id → object URL

// Staattiset tekstit (data-t)
document.querySelectorAll<HTMLElement>("[data-t]").forEach((el) => {
  const target = el.querySelector("span") ?? el;
  target.textContent = t(el.dataset.t as Parameters<typeof t>[0]);
});

const repaginate = () => {
  book.pages = paginate(book.photos, book.pages, specFromSettings(book.settings));
};

async function thumbUrl(id: string): Promise<string> {
  let url = thumbUrls.get(id);
  if (!url) {
    const rec = await getImage(id);
    if (!rec) return "";
    url = URL.createObjectURL(rec.thumb);
    thumbUrls.set(id, url);
  }
  return url;
}

function card(p: Photo): HTMLElement {
  const el = document.createElement("div");
  el.className = "card";
  el.dataset.id = p.id;
  const img = document.createElement("img");
  img.alt = "";
  img.loading = "lazy";
  thumbUrl(p.id).then((u) => (img.src = u));
  const info = document.createElement("div");
  info.className = "info";
  const line = (cls: string, text: string, none: string) => {
    const s = document.createElement("span");
    s.className = text ? cls : `${cls} none`;
    s.textContent = text || none;
    return s;
  };
  info.append(line("d", p.dateText, t("noDate")), line("pl", p.place, t("noPlace")), line("name", p.id, ""));
  el.append(img, info);
  return el;
}

function render() {
  const visible = book.photos.filter((p) => !p.removed);
  $("#stat").textContent = visible.length ? t("photosCount", { n: visible.length, pages: book.pages.length }) : "";
  $("#empty").hidden = visible.length > 0;
  $("#list").replaceChildren(...visible.map(card));
  showUsage();
}

async function showUsage() {
  const bytes = await usage();
  const persisted = (await navigator.storage?.persisted?.().catch(() => false)) ?? false;
  $("#storage").textContent = bytes ? t("storage", { used: `${(bytes / 1e6).toFixed(0)} MB` }) + (persisted ? t("storagePersisted") : "") : "";
}

// ---- Tuonti ----
let busy = false;

async function importFiles(files: File[]) {
  files = files.filter(isImageFile);
  if (!files.length || busy) return;
  busy = true;
  const status = $("#status");
  const taken = new Set(book.photos.map((p) => p.id));
  let added = 0, skipped = 0, failed = 0, noGps = 0;
  try {
    await persist();
    for (const [i, file] of files.entries()) {
      status.textContent = t("importing", { i: i + 1, n: files.length, name: file.name });
      // Sama tiedosto (nimi + koko) on jo kirjassa → ohitetaan
      const same = book.photos.find((p) => p.id === file.name);
      if (same && (await getImage(same.id))?.size === file.size) { skipped++; continue; }
      try {
        const id = uniqueId(file.name, taken);
        const { photo, image } = await importFile(file, id, homeCountry);
        await putImage(image);
        taken.add(id);
        book.photos.push(photo);
        if (photo.lat === null) noGps++;
        added++;
        // Tallennetaan joka kuvan jälkeen: keskeytynyt tuonti ei hukkaa jo tuotuja
        repaginate();
        await saveBook(book);
        $("#list").append(card(photo));
        $("#empty").hidden = true;
      } catch (e) {
        failed++;
        console.error(file.name, e);
      }
    }
  } finally {
    busy = false;
  }
  status.textContent = t("imported", {
    added,
    skipped: skipped ? t("skipped", { n: skipped }) : "",
    failed: failed ? t("failed", { n: failed }) : "",
  });
  if (noGps && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
    $("#notice").textContent = t("iphoneHint");
    $("#notice").hidden = false;
  }
  render(); // aikajärjestykseen
}

$<HTMLInputElement>("#fileInput").addEventListener("change", (e) => {
  const input = e.target as HTMLInputElement;
  importFiles([...(input.files ?? [])]);
  input.value = "";
});

// Vedä ja pudota
let dragDepth = 0;
addEventListener("dragenter", (e) => { if (e.dataTransfer?.types.includes("Files")) { dragDepth++; document.body.classList.add("dragging"); } });
addEventListener("dragleave", () => { if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove("dragging"); } });
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => {
  e.preventDefault();
  dragDepth = 0;
  document.body.classList.remove("dragging");
  importFiles([...(e.dataTransfer?.files ?? [])]);
});

$("#clearBtn").addEventListener("click", async () => {
  if (busy || !confirm(t("confirmClear"))) return;
  await clearAll();
  thumbUrls.forEach((u) => URL.revokeObjectURL(u));
  thumbUrls.clear();
  book = await loadBook();
  render();
});

// ---- Käynnistys ----
loadBook()
  .then((b) => { book = b; render(); })
  .catch((e) => {
    console.error(e);
    book = emptyBook();
    render();
    $("#notice").textContent = t("dbError");
    $("#notice").hidden = false;
  });
