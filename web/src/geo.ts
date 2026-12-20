// Paikannimi GPS-koordinaateista ilman verkkopalvelua: lähin vähintään 1000 asukkaan paikka
// GeoNames-aineistosta (public/geo/places.tsv, tehty scripts/build-places.ts:llä).
// Aineisto ladataan vasta, kun ensimmäinen GPS-tiedollinen kuva tuodaan.

type Place = { name: string; lat: number; lon: number; cc: string; a1: string };
type Index = { grid: Map<string, Place[]>; admin: Record<string, string> };

let index: Promise<Index> | null = null;
const cell = (lat: number, lon: number) => `${Math.floor(lat)},${Math.floor(lon)}`;

function load(): Promise<Index> {
  index ??= fetch(`${import.meta.env.BASE_URL}geo/places.tsv`)
    .then((r) => {
      if (!r.ok) throw new Error(`places.tsv: HTTP ${r.status}`);
      return r.text();
    })
    .then((text) => {
      const lines = text.split("\n");
      const admin = JSON.parse(lines[0]) as Record<string, string>;
      const grid = new Map<string, Place[]>();
      for (let i = 1; i < lines.length; i++) {
        const [name, la, lo, cc, a1] = lines[i].split("\t");
        if (!name) continue;
        const p = { name, lat: +la, lon: +lo, cc, a1 };
        const k = cell(p.lat, p.lon);
        (grid.get(k) ?? grid.set(k, []).get(k)!).push(p);
      }
      return { grid, admin };
    });
  index.catch(() => (index = null)); // epäonnistunut lataus yritetään uudelleen seuraavalla kerralla
  return index;
}

const MAX_KM = 40; // kauempana ei ole järkevää nimeä (esim. merellä)

function nearest(ix: Index, lat: number, lon: number): Place | null {
  let best: Place | null = null, bestD = Infinity;
  const cos = Math.cos((lat * Math.PI) / 180);
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++)
      for (const p of ix.grid.get(cell(lat + dy, lon + dx)) ?? []) {
        const d = (p.lat - lat) ** 2 + ((p.lon - lon) * cos) ** 2;
        if (d < bestD) { bestD = d; best = p; }
      }
  return best && Math.sqrt(bestD) * 111 <= MAX_KM ? best : null;
}

// Osavaltio/provinssi maan sijaan näissä maissa (esim. "Scottsdale, Arizona")
const SHOW_REGION = new Set(["US", "CA", "AU"]);

export async function placeName(lat: number, lon: number, homeCountry: string, lang = "fi"): Promise<string> {
  const ix = await load();
  const p = nearest(ix, lat, lon);
  if (!p) return "";
  if (p.cc === homeCountry) return p.name;
  const region = ix.admin[`${p.cc}.${p.a1}`];
  if (SHOW_REGION.has(p.cc) && region) return `${p.name}, ${region}`;
  let country = p.cc;
  try {
    country = new Intl.DisplayNames([lang], { type: "region" }).of(p.cc) ?? p.cc;
  } catch { /* vanha selain: maakoodi */ }
  return `${p.name}, ${country}`;
}

// Kotimaa selaimen kielestä (fi → FI); kotimaan nimeä ei lisätä paikkaan
export function defaultHomeCountry(): string {
  try {
    return new Intl.Locale(navigator.language).maximize().region ?? "";
  } catch {
    return "";
  }
}
