// Kaikki säädettävät asetukset yhdessä paikassa.
// Mitat: Kuvatkirjaksi.fi, Select kovakantinen A4 vaaka (TeePDF_yleisohje_kuvatkirjaksi.pdf)

import { existsSync, readFileSync } from "node:fs";

// Tutut paikat (kotiosoitteet) ovat erillisessä tiedostossa, joka ei mene gittiin.
// Malli: known-places.example.json
const KNOWN_PLACES_FILE = "known-places.json";
const knownPlaces: string[] = existsSync(KNOWN_PLACES_FILE)
  ? JSON.parse(readFileSync(KNOWN_PLACES_FILE, "utf8"))
  : [];

export const CONFIG = {
  // Kansio, johon kopioit iPhonen kuvat (JPG/HEIC)
  photosDir: "photos",
  // Tänne syntyy käsitellyt kuvat, book.json ja PDF:t
  dataDir: "data",
  outDir: "out",

  // Tutut paikat: näkyvät ehdotuksina editorin (npm run edit) paikka-kentässä.
  // Luetaan tiedostosta known-places.json (ei gitissä).
  knownPlaces,

  title: "Joulukansio 2026",
  subtitle: "",

  // Sivun leikattu koko (taittokoko) mm
  pageW: 294,
  pageH: 210,
  bleed: 3, // leikkuuvara joka reunaan
  // Marginaalit leikatusta reunasta mitattuna
  marginOuter: 8,
  marginInner: 14, // sidonnan puoli – pidä kuvat ja teksti kaukana saumasta (kovakannessa osa sivusta jää taitteeseen)
  marginTop: 8,
  marginBottom: 8,
  gap: 3.5, // kuvien väli
  // Ulkoasu: klassinen | galleria | polaroid | ilta  (src/themes.ts)
  theme: "galleria",
  // false = kuvat alkuperäisessä kuvasuhteessa ilman rajausta (rivitaitto), true = vanha ruudukko, kuvat rajataan
  cropPhotos: false,

  // Sivumäärä 24–80 (Select A4 vaaka)
  minPages: 24,
  maxPages: 80,
  photosPerPage: 3, // tavoite kuvaa/sivu automaattisivutuksessa (200 kuvaa / 80 sivua => vähintään 3)
  maxPhotosPerPage: 6, // enimmäismäärä kuvia sivulla (väliotsikkoryhmät jaetaan tasaisesti 1–6 kuvan sivuille)

  // Kansi (ylivetokansi): 22 + 308 + 9 + 308 + 22 = 669 × 264 mm (+ leikkuuvara)
  cover: {
    turnIn: 22, // HUOM: ohjeessa mainitaan myös 20 mm – varmista asiakaspalvelusta
    panelW: 308,
    panelH: 220,
    spine: 9,
    bleed: 3, // varmista, onko kannessa 3 vai 5 mm
    coverPhotoId: "", // tyhjä = ensimmäinen kuva; muuten kuvan id book.jsonista
    backColor: "#1f2a30",
    textColor: "#ffffff",
  },

  // Kuvien käsittely: pitkä sivu max px (≈300 ppi koko sivun leveydellä)
  maxImagePx: 3600,
  jpegQuality: 90,

  // Käänteinen geokoodaus (OpenStreetMap Nominatim, max 1 pyyntö/s)
  geocode: true,
  geocodeUserAgent: "valokuvakirja/1.0 (+https://github.com/wzq77/Valokuvakirja)",
  homeCountry: "Suomi", // kotimaan nimeä ei lisätä paikkaan
};
