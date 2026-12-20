// Kuvalista ja muokkaus selaimessa (vastaa Mac-editorin käyttöliittymää, src/editor.ts).
// Muutokset tehdään ytimen säännöillä (src/core/edit.ts) ja tallennetaan heti IndexedDB:hen.
import { deletePhoto, nearbyPlaces, setRemoved, setSection, updatePhoto, type PhotoChanges } from "../../src/core/edit.js";
import type { Photo } from "../../src/core/types.js";
import { deleteImage, getImage } from "./db.js";
import { t } from "./i18n.js";
import { save, spec, state } from "./store.js";

const $ = <T extends Element = HTMLElement>(sel: string, el: ParentNode = document) => el.querySelector(sel) as T;
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);
const entryOf = (id: string) => document.querySelector<HTMLElement>(`.entry[data-id="${CSS.escape(id)}"]`);

// ---- Tila ja tallennus ----
export function setStatus(msg: string, err = false) {
  const s = $("#status");
  s.textContent = msg;
  s.className = err ? "err" : "";
}

async function commit() {
  setStatus(t("saving"));
  try {
    await save();
    setStatus(t("saved"));
    return true;
  } catch (e: any) {
    console.error(e);
    setStatus(t("saveError", { msg: e?.message ?? String(e) }), true);
    return false;
  }
}

// ---- Kuvat (object URL:t muistiin) ----
const thumbs = new Map<string, string>();
async function thumbUrl(id: string) {
  let u = thumbs.get(id);
  if (!u) {
    const rec = await getImage(id);
    if (!rec) return "";
    u = URL.createObjectURL(rec.thumb);
    thumbs.set(id, u);
  }
  return u;
}
export function forgetImages() {
  thumbs.forEach((u) => URL.revokeObjectURL(u));
  thumbs.clear();
}
function setThumb(img: HTMLImageElement, id: string) {
  thumbUrl(id).then((u) => u && (img.src = u));
}

let zoomUrl = "";
async function zoom(id: string) {
  const rec = await getImage(id);
  if (!rec) return;
  URL.revokeObjectURL(zoomUrl);
  zoomUrl = URL.createObjectURL(rec.full);
  $<HTMLImageElement>("#zoom img").src = zoomUrl;
  $("#zoom").classList.add("open");
}
function closeZoom() {
  $("#zoom").classList.remove("open");
  $<HTMLImageElement>("#zoom img").removeAttribute("src");
  URL.revokeObjectURL(zoomUrl);
  zoomUrl = "";
}
$("#zoom").addEventListener("click", closeZoom);
document.addEventListener("keydown", (e) => e.key === "Escape" && closeZoom());

// ---- Ylätunniste ----
export function updateStat() {
  const { book } = state;
  const inBook = book.photos.filter((p) => !p.removed);
  const stat = $("#stat");
  if (!inBook.length) { stat.textContent = ""; return; }
  const done = inBook.filter((p) => p.text.trim()).length;
  const max = spec().maxPages;
  const warn = book.pages.length > max ? t("tooManyPages", { max }) : "";
  stat.textContent = t("stat", { done, n: inBook.length, pages: book.pages.length }) + warn;
  stat.classList.toggle("warn", !!warn);
}

function updatePlaces() {
  const used = [...new Set(state.book.photos.map((p) => p.place.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fi"));
  $("#places").innerHTML = used.map((v) => `<option value="${esc(v)}">`).join("");
}

function applyFilter() {
  const only = $<HTMLInputElement>("#onlyEmpty").checked;
  const byId = new Map(state.book.photos.map((p) => [p.id, p]));
  document.querySelectorAll<HTMLElement>(".entry").forEach((el) => {
    el.classList.toggle("hidden", only && !!byId.get(el.dataset.id!)?.text.trim());
  });
}
$("#onlyEmpty").addEventListener("change", applyFilter);

// Piirretään uudelleen niin, että kuva `id` pysyy samassa kohdassa ruutua
function rerenderKeeping(id: string | undefined, y: number | null) {
  render();
  const again = id && entryOf(id);
  if (again && y !== null) window.scrollBy(0, again.getBoundingClientRect().top - y);
}

// ---- Väliotsikot ----
async function saveSection(id: string, data: { section?: string; sectionEnd?: boolean }) {
  const y = entryOf(id)?.getBoundingClientRect().top ?? null;
  if (!setSection(state.book, id, data, spec())) return;
  await commit();
  rerenderKeeping(id, y);
}

function sectionBar(p: Pick<Photo, "id" | "section">, info: string) {
  const bar = document.createElement("div");
  bar.className = "section";
  bar.innerHTML = `<input type="text" placeholder="${esc(t("sectionPh"))}" value="${esc(p.section)}">` +
    `<span class="info">${esc(info)}</span><button type="button" class="del" title="${esc(t("delSection"))}" aria-label="${esc(t("delSection"))}">×</button>`;
  const inp = $<HTMLInputElement>("input", bar);
  inp.addEventListener("change", () => saveSection(p.id, { section: inp.value }));
  $(".del", bar).addEventListener("click", () => saveSection(p.id, { section: "" }));
  return bar;
}

function endBar(p: Photo, prevTitle: string | null) {
  const bar = document.createElement("div");
  bar.className = "secend";
  bar.innerHTML = `<span>${esc(prevTitle ? t("endsTitled", { title: prevTitle }) : t("endsPlain"))}</span>` +
    `<button type="button" title="${esc(t("delEnd"))}" aria-label="${esc(t("delEnd"))}">×</button>`;
  $("button", bar).addEventListener("click", () => saveSection(p.id, { sectionEnd: false }));
  return bar;
}

function addSectionButton(p: Photo, inTitle: string | null): HTMLElement {
  const box = document.createElement("div");
  box.className = "addsec";
  box.innerHTML = `<button type="button" class="add">${esc(t("addSection"))}</button>` +
    (inTitle ? `<button type="button" class="end" title="${esc(t("endHereTitle", { title: inTitle }))}">${esc(t("endHere"))}</button>` : "");
  $(".end", box)?.addEventListener("click", () => saveSection(p.id, { sectionEnd: true }));
  $(".add", box).addEventListener("click", () => {
    const bar = sectionBar({ id: p.id, section: "" }, t("sectionNew"));
    box.replaceWith(bar);
    const inp = $<HTMLInputElement>("input", bar);
    inp.focus();
    // Tyhjäksi jätetty kenttä → nappi takaisin
    inp.addEventListener("blur", () => { if (!inp.value.trim() && bar.isConnected) bar.replaceWith(addSectionButton(p, inTitle)); });
  });
  return box;
}

// ---- Paikannimi muille saman paikan kuville ----
function offerNearby(el: HTMLElement, p: Photo, prev: string) {
  const box = $(".nearby", el);
  box.innerHTML = "";
  if (!p.place.trim()) return;
  const isAuto = (s: string) => state.autoPlaces.has(s);
  const { replace, kept } = nearbyPlaces(state.book, p.id, prev, isAuto);
  const note = kept.length ? `<span class="note">${esc(t("nearbyKept", { n: kept.length }))}</span>` : "";
  if (!replace.length) { box.innerHTML = note; return; }
  box.innerHTML = `<button type="button">${esc(t("nearbyOffer", { place: p.place, n: replace.length }))}</button>${note}`;
  $("button", box).addEventListener("click", async () => {
    // Lasketaan uudelleen napin painohetkellä (kirja voi muuttua välillä)
    const now = nearbyPlaces(state.book, p.id, prev, isAuto);
    for (const q of now.replace) {
      q.place = p.place;
      const f = entryOf(q.id) && $<HTMLInputElement>("[data-k=place]", entryOf(q.id)!);
      if (f) { f.value = p.place; f.classList.remove("missing"); }
    }
    if (!(await commit())) return;
    box.innerHTML = `<span class="note">${esc(t("nearbyDone", { place: p.place, n: now.replace.length }))}</span>`;
    updatePlaces();
  });
}

// ---- Kuvakortti ----
function photoCard(p: Photo) {
  const el = document.createElement("div");
  el.className = "photo";
  el.innerHTML =
    `<img alt="">` +
    `<div class="fields">` +
    `<label>${esc(t("date"))}<input type="text" data-k="dateText" value="${esc(p.dateText)}" placeholder="${esc(t("datePh"))}" inputmode="decimal"></label>` +
    `<label>${esc(t("place"))}<input type="text" data-k="place" value="${esc(p.place)}" list="places" placeholder="${esc(t("placePh"))}"></label>` +
    `<div class="nearby"></div>` +
    `<label>${esc(t("text"))}<textarea data-k="text" rows="2" placeholder="${esc(t("textPh"))}">${esc(p.text)}</textarea></label>` +
    `<label class="check"><input type="checkbox" data-k="showMeta"${p.showMeta ? " checked" : ""}> ${esc(t("showMeta"))}</label>` +
    `<div class="meta"><span class="name">${esc(p.id)}</span> · <button type="button" class="remove" title="${esc(t("removeTitle"))}">${esc(t("remove"))}</button><span class="words"></span></div>` +
    `</div>`;
  const img = $<HTMLImageElement>("img", el);
  img.loading = "lazy";
  setThumb(img, p.id);
  img.addEventListener("click", () => zoom(p.id));
  const wc = $(".words", el);
  const refresh = () => {
    el.querySelectorAll<HTMLInputElement>("[data-k=dateText],[data-k=place]").forEach((f) => f.classList.toggle("missing", !f.value.trim()));
    const n = words($<HTMLTextAreaElement>("[data-k=text]", el).value);
    wc.textContent = n ? t("words", { n }) : "";
    wc.classList.toggle("over", n > 8);
  };
  refresh();
  el.querySelectorAll<HTMLInputElement>("[data-k]").forEach((f) => {
    const k = f.dataset.k!;
    f.addEventListener("input", refresh);
    f.addEventListener("change", async () => {
      const prev = p.place;
      const changes: PhotoChanges = { [k]: f.type === "checkbox" ? f.checked : f.value };
      const oldPage = state.book.pages.findIndex((pg) => pg.photos.includes(p.id));
      const r = updatePhoto(state.book, p.id, changes, spec());
      if (!r) return;
      if (!(await commit())) return;
      updateStat();
      if (k === "place") { updatePlaces(); offerNearby(el, p, prev); }
      if (r.note === "badDate") setStatus(t("badDate"), true);
      if (r.reordered) showMoved(p.id, oldPage);
    });
  });
  $(".remove", el).addEventListener("click", () => remove(p.id, true));
  return el;
}

// Päivämäärän muutos järjesti kirjan uudelleen: piirretään ja näytetään kuva uudella paikallaan
function showMoved(id: string, oldPage: number) {
  render();
  const newPage = state.book.pages.findIndex((pg) => pg.photos.includes(id));
  const el = entryOf(id)?.querySelector(".photo");
  if (!el || newPage === oldPage) return;
  el.scrollIntoView({ block: "center" });
  flash([el]);
  setStatus(t("movedTo", { n: newPage + 1 }));
}

function flash(els: Element[], ms = 2500) {
  els.forEach((el) => { el.classList.add("moved"); setTimeout(() => el.classList.remove("moved"), ms); });
}

// ---- Poisto ja palautus ----
async function remove(id: string, removed: boolean) {
  const ids = [...document.querySelectorAll<HTMLElement>(".entry")].map((e) => e.dataset.id!);
  const i = ids.indexOf(id);
  const keepId = removed ? ids[i + 1] ?? ids[i - 1] : id;
  const y = removed ? entryOf(id)?.getBoundingClientRect().top ?? null : null;
  if (!setRemoved(state.book, id, removed, spec())) return;
  if (!(await commit())) return;
  if (removed) rerenderKeeping(keepId, y);
  else { render(); entryOf(id)?.scrollIntoView({ block: "center" }); }
  setStatus(removed ? t("removedOk") : t("restoredOk"));
}

async function deleteForever(p: Photo) {
  if (!confirm(t("confirmDelete", { name: p.id }))) return;
  if (!deletePhoto(state.book, p.id, spec())) return;
  if (!(await commit())) return;
  await deleteImage(p.id);
  const u = thumbs.get(p.id);
  if (u) { URL.revokeObjectURL(u); thumbs.delete(p.id); }
  render();
  setStatus(t("deletedOk"));
}

function removedList() {
  const gone = state.book.photos.filter((p) => p.removed);
  const box = document.createElement("section");
  box.id = "removed";
  if (!gone.length) return box;
  box.innerHTML = `<h2>${esc(t("removedHead", { n: gone.length }))}</h2><div class="grid"></div>`;
  for (const p of gone) {
    const it = document.createElement("div");
    it.className = "item";
    it.dataset.id = p.id;
    it.innerHTML = `<img alt=""><div>${esc(p.dateText || p.id)}</div>` +
      `<button type="button" class="restore">${esc(t("restore"))}</button>` +
      `<button type="button" class="link danger forever">${esc(t("deleteForever"))}</button>`;
    const img = $<HTMLImageElement>("img", it);
    img.loading = "lazy";
    setThumb(img, p.id);
    img.addEventListener("click", () => zoom(p.id));
    $(".restore", it).addEventListener("click", () => remove(p.id, false));
    $(".forever", it).addEventListener("click", () => deleteForever(p));
    $(".grid", box).append(it);
  }
  return box;
}

// ---- Koko lista ----
export function render() {
  const { book } = state;
  const byId = new Map(book.photos.map((p) => [p.id, p]));
  const list = $("#list");
  list.replaceChildren();
  $("#empty").hidden = book.photos.some((p) => !p.removed);

  // Väliotsikoiden koko: montako kuvaa ja sivua kunkin alla
  const secInfo = new Map<string, { photos: number; pages: number }>();
  let cur: { photos: number; pages: number } | null = null;
  for (const pg of book.pages) {
    const first = byId.get(pg.photos[0]);
    if (first?.section?.trim()) { cur = { photos: 0, pages: 0 }; secInfo.set(first.id, cur); }
    else if (first?.sectionEnd) cur = null;
    if (cur) { cur.photos += pg.photos.length; cur.pages++; }
  }

  let curTitle: string | null = null; // väliotsikko, jonka alueella ollaan
  book.pages.forEach((page, i) => {
    page.photos.forEach((id, j) => {
      const p = byId.get(id);
      if (!p) return;
      const entry = document.createElement("div");
      entry.className = "entry";
      entry.dataset.id = id;
      const info = secInfo.get(id);
      if (p.section?.trim() && info) {
        entry.append(sectionBar(p, t("sectionInfo", { photos: info.photos, pages: info.pages, pagesWord: t(info.pages === 1 ? "page1" : "pageN") })));
        curTitle = p.section.trim();
      } else if (p.sectionEnd) {
        entry.append(endBar(p, curTitle));
        curTitle = null;
      } else {
        entry.append(addSectionButton(p, curTitle));
      }
      if (j === 0) {
        const br = document.createElement("div");
        br.className = "pagebreak";
        const n = page.photos.length;
        br.textContent = t("pageBreak", { n: i + 1, count: n, photosWord: t(n === 1 ? "photo1" : "photoN") });
        entry.append(br);
      }
      entry.append(photoCard(p));
      list.append(entry);
    });
  });
  list.append(removedList());
  updateStat();
  updatePlaces();
  applyFilter();
}

// Tuonnin jälkeen: näytetään ensimmäinen lisätty kuva ja korostetaan kaikki lisätyt hetken
export function showAdded(ids: string[]) {
  const els = ids.map((id) => entryOf(id)?.querySelector(".photo")).filter((e): e is Element => !!e);
  els.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
  els[0]?.scrollIntoView({ block: "center" });
  flash(els, 4000);
}

// Tallenna myös, jos sivu suljetaan tai sovellus vaihtuu kesken kirjoituksen (iPhone)
const blurActive = () => (document.activeElement as HTMLElement | null)?.blur?.();
addEventListener("pagehide", blurActive);
document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && blurActive());
