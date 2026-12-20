// Valokuvakirja selaimessa: kuvien tuonti (3a) ja editori (3b).
import { setRemoved } from "../../src/core/edit.js";
import { paginate } from "../../src/core/pages.js";
import { clearAll, getImage, persist, putImage, usage } from "./db.js";
import { forgetImages, render, setStatus, showAdded } from "./editor.js";
import { defaultHomeCountry } from "./geo.js";
import { t } from "./i18n.js";
import { importFile, isImageFile, uniqueId } from "./importer.js";
import { load, save, spec, state } from "./store.js";

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const homeCountry = defaultHomeCountry();

// Staattiset tekstit (data-t)
document.querySelectorAll<HTMLElement>("[data-t]").forEach((el) => {
  const target = el.querySelector("span") ?? el;
  target.textContent = t(el.dataset.t as Parameters<typeof t>[0]);
});

function refresh() {
  render();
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
  document.body.classList.add("busy");
  const { book } = state;
  const taken = new Set(book.photos.map((p) => p.id));
  const addedIds: string[] = [];
  let skipped = 0, restored = 0, failed = 0, noGps = 0;
  try {
    await persist();
    for (const [i, file] of files.entries()) {
      setStatus(t("importing", { i: i + 1, n: files.length, name: file.name }));
      // Sama tiedosto (nimi + koko) jo kirjassa → ohitetaan; poistettu palautetaan
      const same = book.photos.find((p) => p.id === file.name);
      if (same && (await getImage(same.id))?.size === file.size) {
        if (same.removed) {
          setRemoved(book, same.id, false, spec());
          await save();
          restored++;
          addedIds.push(same.id);
        } else skipped++;
        continue;
      }
      try {
        const id = uniqueId(file.name, taken);
        const { photo, image } = await importFile(file, id, homeCountry);
        await putImage(image);
        taken.add(id);
        book.photos.push(photo);
        if (photo.place) state.autoPlaces.add(photo.place);
        if (photo.lat === null) noGps++;
        addedIds.push(id);
        // Tallennetaan joka kuvan jälkeen: keskeytynyt tuonti ei hukkaa jo tuotuja
        book.pages = paginate(book.photos, book.pages, spec());
        await save();
      } catch (e) {
        failed++;
        console.error(file.name, e);
      }
    }
  } finally {
    busy = false;
    document.body.classList.remove("busy");
  }
  refresh();
  showAdded(addedIds);
  setStatus(t("imported", {
    added: addedIds.length - restored,
    skipped: skipped ? t("skipped", { n: skipped }) : "",
    restored: restored ? t("restoredN", { n: restored }) : "",
    failed: failed ? t("failed", { n: failed }) : "",
  }), failed > 0);
  if (noGps && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
    $("#notice").textContent = t("iphoneHint");
    $("#notice").hidden = false;
  }
}

$<HTMLInputElement>("#fileInput").addEventListener("change", (e) => {
  const input = e.target as HTMLInputElement;
  importFiles([...(input.files ?? [])]);
  input.value = "";
});

// Vedä ja pudota
let dragDepth = 0;
const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
addEventListener("dragenter", (e) => { if (hasFiles(e)) { dragDepth++; document.body.classList.add("dragging"); } });
addEventListener("dragleave", () => { if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove("dragging"); } });
addEventListener("dragover", (e) => { if (hasFiles(e)) e.preventDefault(); });
addEventListener("drop", (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0;
  document.body.classList.remove("dragging");
  importFiles([...(e.dataTransfer?.files ?? [])]);
});

$("#clearBtn").addEventListener("click", async () => {
  if (busy || !confirm(t("confirmClear"))) return;
  await clearAll();
  forgetImages();
  await load();
  refresh();
});

// ---- Käynnistys ----
load()
  .catch((e) => {
    console.error(e);
    $("#notice").textContent = t("dbError");
    $("#notice").hidden = false;
  })
  .then(refresh);
