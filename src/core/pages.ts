// Sivutus: kuvat aikajärjestykseen, väliotsikoiden mukaan ryhmiin ja ryhmät sivuille.
//
// Väliotsikko on kuvan kenttä `section`: se alkaa siitä kuvasta ja jatkuu seuraavaan
// väliotsikolliseen kuvaan asti. Jokainen väliotsikko aloittaa uuden sivun, ja sen kuvat
// jaetaan tasaisesti sivuille (1–maxPhotosPerPage kuvaa/sivu). Väliotsikko näkyy ryhmän
// ensimmäisen sivun otsikkona. Loppumerkki (`sectionEnd: true`) päättää alueen ennen kuvaa:
// siitä alkaa uusi ryhmä ilman väliotsikkoa (myös uudelta sivulta).
import type { BookSpec } from "./spec.js";
import type { Page, Photo } from "./types.js";

export type PaginationSpec = Pick<BookSpec, "minPages" | "maxPages" | "photosPerPage" | "maxPhotosPerPage">;

// Aikajärjestys; kuvat ilman päivämäärää loppuun (keskenään tiedostonimen mukaan)
export const byTime = (a: Photo, b: Photo) =>
  (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.id.localeCompare(b.id);

type Group = { title?: string; photos: Photo[] };

function groups(sorted: Photo[]): Group[] {
  const out: Group[] = [];
  for (const p of sorted) {
    const title = p.section?.trim();
    if (title || p.sectionEnd || out.length === 0) out.push({ title: title || undefined, photos: [] });
    out[out.length - 1].photos.push(p);
  }
  return out;
}

// n kuvaa tasaisesti sivuille, noin `target` kuvaa/sivu, enintään maxPhotosPerPage.
// Pyöristys lähimpään, jotta pieni ylijäämä ei tee omaa sivua: (target 3) 4 → 4, 5 → 3+2, 7 → 4+3, 8 → 3+3+2
function split(n: number, target: number, maxPer: number): number[] {
  const k = Math.max(1, Math.round(n / target), Math.ceil(n / Math.max(1, maxPer)));
  const base = Math.floor(n / k);
  return Array.from({ length: k }, (_, i) => base + (i < n % k ? 1 : 0));
}

function build(gs: Group[], target: number, maxPer: number): Page[] {
  const pages: Page[] = [];
  for (const g of gs) {
    let i = 0;
    split(g.photos.length, target, maxPer).forEach((size, j) => {
      const pg: Page = { layout: "auto", photos: g.photos.slice(i, i + size).map((p) => p.id) };
      if (j === 0 && g.title) pg.title = g.title;
      pages.push(pg);
      i += size;
    });
  }
  return pages;
}

// Vanhat sivuotsikot (ennen väliotsikoita) → väliotsikoksi otsikoidun sivun ensimmäiselle kuvalle.
// Tehdään vain, jos yhdelläkään kuvalla ei vielä ole section-kenttää.
function migrateTitles(photos: Photo[], oldPages: Page[]) {
  if (photos.some((p) => p.section !== undefined)) return;
  const byId = new Map(photos.map((p) => [p.id, p]));
  for (const pg of oldPages) {
    const first = pg.photos.map((id) => byId.get(id)).find(Boolean);
    if (pg.title && first) first.section = pg.title;
  }
}

// Sivutus kokonaan uudelleen. Muuttaa photos-taulukon aikajärjestykseen (paikallaan).
// Käsin asetettu layout säilyy, jos sivulle osuvat täsmälleen samat kuvat kuin ennen.
export function paginate(photos: Photo[], oldPages: Page[], spec: PaginationSpec): Page[] {
  migrateTitles(photos, oldPages);
  photos.sort(byTime);
  const kept = photos.filter((p) => !p.removed); // poistetut kuvat eivät tule sivuille
  const gs = groups(kept);
  const max = Math.max(1, spec.maxPhotosPerPage);

  // Tavoite kuvaa/sivu: oletus photosPerPage, mutta pienempi jos sivuja tulisi alle minimin
  // ja suurempi (max 6) jos sivuja tulisi yli maksimin.
  let target = Math.max(1, Math.min(spec.photosPerPage, Math.floor(kept.length / spec.minPages) || 1));
  let pages = build(gs, target, max);
  while (pages.length > spec.maxPages && target < max) pages = build(gs, ++target, max);

  const oldLayout = new Map(oldPages.filter((pg) => pg.layout !== "auto").map((pg) => [pg.photos.join("|"), pg.layout]));
  for (const pg of pages) pg.layout = oldLayout.get(pg.photos.join("|")) ?? "auto";
  return pages;
}
