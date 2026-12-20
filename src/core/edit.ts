// Kirjan muokkaussäännöt, yhteiset Mac-editorille (src/editor.ts) ja selainversiolle (web/).
// Funktiot muuttavat annettua kirjaa paikallaan ja sivuttavat sen tarvittaessa uudelleen.
import { paginate, type PaginationSpec } from "./pages.js";
import type { Book, Photo } from "./types.js";

export const PHOTO_FIELDS = ["dateText", "place", "text", "showMeta"] as const;
export type PhotoChanges = Partial<Record<(typeof PHOTO_FIELDS)[number], unknown>>;

// Päivämääräkentän tulkinta: "24.12.2025", "24.12." (vuosi ennallaan), "24.12.2025 18.30" / "klo 18:30".
// Kellonaika säilyy entisenä, jos sitä ei anneta (järjestys saman päivän sisällä pysyy). null = ei tulkittavissa.
export function parseFiDate(s: string, old: Date | null): Date | null {
  const m = s.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})?(?:\s+(?:klo\s+)?(\d{1,2})[.:](\d{2}))?$/);
  if (!m) return null;
  const [, d, mo, y, hh, mm] = m;
  if (!y && !old) return null;
  const year = y ? Number(y) : old!.getFullYear();
  const dt = new Date(
    year, Number(mo) - 1, Number(d),
    hh ? Number(hh) : old ? old.getHours() : 12,
    mm ? Number(mm) : old ? old.getMinutes() : 0,
    hh ? 0 : old ? old.getSeconds() : 0,
  );
  if (dt.getMonth() !== Number(mo) - 1 || dt.getDate() !== Number(d)) return null; // esim. 31.2.
  return dt;
}

// Väliotsikko tai loppumerkki siirtyy kuvalta `from` kuvalle `to` (jos `to`:lla ei omaa merkkiä)
function moveMarker(from: Photo, to: Photo | undefined): boolean {
  if (!to || to.id === from.id || to.section?.trim() || to.sectionEnd || !(from.section?.trim() || from.sectionEnd)) return false;
  if (from.section?.trim()) { to.section = from.section; from.section = ""; }
  else { to.sectionEnd = true; delete from.sectionEnd; }
  return true;
}

export type PhotoUpdate = { photo: Photo; reordered: boolean; note?: "badDate" };

// Kuvan kenttien muutos. Päivämäärätekstin muutos päivittää myös ajan (date + dateManual) ja
// järjestää kuvan uudelleen; väliotsikko/loppumerkki pysyy paikallaan (siirtyy seuraavalle kuvalle).
// note "badDate": päivämäärää ei tunnistettu → kuvan paikka kirjassa ei muuttunut.
export function updatePhoto(book: Book, id: string, changes: PhotoChanges, spec: PaginationSpec): PhotoUpdate | null {
  const p = book.photos.find((x) => x.id === id);
  if (!p) return null;
  for (const k of PHOTO_FIELDS) {
    if (k in changes) (p as any)[k] = k === "showMeta" ? !!changes[k] : String(changes[k]);
  }
  let reordered = false;
  let note: PhotoUpdate["note"];
  if ("dateText" in changes && p.dateText.trim()) {
    const dt = parseFiDate(p.dateText, p.date ? new Date(p.date) : null);
    if (!dt) note = "badDate";
    else if (dt.toISOString() !== p.date) {
      const before = book.photos.filter((x) => !x.removed).map((x) => x.id);
      p.date = dt.toISOString();
      p.dateManual = true;
      book.pages = paginate(book.photos, book.pages, spec);
      const after = book.photos.filter((x) => !x.removed).map((x) => x.id);
      if (before.join("|") !== after.join("|")) {
        const next = book.photos.find((x) => x.id === before[before.indexOf(id) + 1]);
        if (moveMarker(p, next)) book.pages = paginate(book.photos, book.pages, spec);
      }
      reordered = true;
    }
  }
  return { photo: p, reordered, note };
}

// Väliotsikko alkaa tästä kuvasta (section, tyhjä = poista) ja/tai loppumerkki ennen tätä kuvaa (sectionEnd).
// Poistettu väliotsikko jää tyhjäksi merkkijonoksi, jotta vanhoja sivuotsikoita ei tuoda takaisin.
export function setSection(book: Book, id: string, data: { section?: unknown; sectionEnd?: unknown }, spec: PaginationSpec): boolean {
  const p = book.photos.find((x) => x.id === id);
  if (!p) return false;
  delete p.markerFrom; // käsin muutettu → ei enää palauteta automaattisesti
  if ("section" in data) {
    p.section = String(data.section ?? "").trim();
    if (p.section) delete p.sectionEnd; // väliotsikko päättää edellisen alueen jo itsessään
  }
  if ("sectionEnd" in data) {
    if (data.sectionEnd) { p.sectionEnd = true; if (p.section) p.section = ""; }
    else delete p.sectionEnd;
  }
  book.pages = paginate(book.photos, book.pages, spec);
  return true;
}

// Poista kirjasta / palauta. Poistetun kuvan väliotsikko tai loppumerkki siirtyy seuraavalle
// kirjassa olevalle kuvalle (markerFrom muistaa mistä) ja palaa, kun kuva palautetaan.
export function setRemoved(book: Book, id: string, removed: boolean, spec: PaginationSpec): boolean {
  const i = book.photos.findIndex((x) => x.id === id);
  const p = book.photos[i];
  if (!p) return false;
  if (removed && !p.removed) {
    const next = book.photos.slice(i + 1).find((x) => !x.removed);
    if (moveMarker(p, next)) next!.markerFrom = p.id;
    p.removed = true;
  } else if (!removed && p.removed) {
    delete p.removed;
    const holder = book.photos.find((x) => x.markerFrom === id);
    if (holder) {
      if (holder.section?.trim()) { p.section = holder.section; holder.section = ""; }
      else if (holder.sectionEnd) { p.sectionEnd = true; delete holder.sectionEnd; }
      delete holder.markerFrom;
    }
  }
  book.pages = paginate(book.photos, book.pages, spec);
  return true;
}

// Kuva pois kirjasta kokonaan (selainversion "Poista lopullisesti"); kuvan on oltava jo poistettu.
export function deletePhoto(book: Book, id: string, spec: PaginationSpec): boolean {
  const p = book.photos.find((x) => x.id === id);
  if (!p?.removed) return false;
  book.photos = book.photos.filter((x) => x !== p);
  for (const x of book.photos) if (x.markerFrom === id) delete x.markerFrom;
  book.pages = paginate(book.photos, book.pages, spec);
  return true;
}

// ---- Muokattu paikannimi myös saman paikan muihin kuviin ----
export const NEAR_M = 100; // kuinka lähellä esimerkkikuvaa otetut kuvat saavat saman paikan

export const distM = (a: Pick<Photo, "lat" | "lon">, b: Pick<Photo, "lat" | "lon">) => {
  const r = Math.PI / 180;
  const x = (b.lon! - a.lon!) * r * Math.cos(((a.lat! + b.lat!) / 2) * r);
  const y = (b.lat! - a.lat!) * r;
  return Math.hypot(x, y) * 6371e3;
};

// Ehdokkaat uudelle paikannimelle:
//  1) kuvat, joilla on sama vanha nimi kuin muokatulla kuvalla oli (prev), esim. kaikki "Haaga, Helsinki"
//  2) ≤ NEAR_M päässä otetut kuvat, joiden paikka on tyhjä tai automaattisesti haettu (isAuto)
// Lähellä olevat, käsin nimetyt (eri nimi kuin prev) jätetään ennalleen → "kept".
export function nearbyPlaces(book: Book, id: string, prev: string, isAuto: (place: string) => boolean) {
  const ex = book.photos.find((x) => x.id === id);
  if (!ex || !ex.place.trim()) return { ex, replace: [] as Photo[], kept: [] as Photo[] };
  const hasPos = ex.lat != null && ex.lon != null;
  const replace: Photo[] = [];
  const kept: Photo[] = [];
  for (const p of book.photos) {
    if (p.id === id || p.place === ex.place) continue;
    if (prev.trim() && p.place === prev) { replace.push(p); continue; }
    if (!hasPos || p.lat == null || p.lon == null || distM(ex, p) > NEAR_M) continue;
    (!p.place.trim() || isAuto(p.place) ? replace : kept).push(p);
  }
  return { ex, replace, kept };
}
