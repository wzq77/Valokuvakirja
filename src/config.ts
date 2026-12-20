// Mac-version (Node) asetukset. Kirjan mitat tulevat tuoteprofiilista (src/core/spec.ts),
// tässä vain tämän kirjan valinnat ja Node-version omat asetukset.

import { existsSync, readFileSync } from "node:fs";
import { makeSpec } from "./core/spec.js";

// Tutut paikat (kotiosoitteet) ovat erillisessä tiedostossa, joka ei mene gittiin.
// Malli: known-places.example.json
const KNOWN_PLACES_FILE = "known-places.json";
const knownPlaces: string[] = existsSync(KNOWN_PLACES_FILE)
  ? JSON.parse(readFileSync(KNOWN_PLACES_FILE, "utf8"))
  : [];

// Kirjatuote + tämän kirjan valinnat (oletukset: DEFAULT_OPTIONS)
export const SPEC = makeSpec("kuvatkirjaksi-select-a4-vaaka", {
  marginOuter: 8,
  marginInner: 14, // sidonnan puoli – pidä kuvat ja teksti kaukana saumasta
  marginTop: 8,
  marginBottom: 8,
  gap: 3.5, // kuvien väli
  theme: "galleria", // klassinen | galleria | polaroid | ilta (src/core/themes.ts)
  cropPhotos: false, // false = kuvat alkuperäisessä kuvasuhteessa ilman rajausta
  balance: Number(process.env.BALANCE ?? 0.7), // 0 = yksi iso + pikkukuvat, 1 = tasakokoiset
  photosPerPage: 3, // tavoite kuvaa/sivu automaattisivutuksessa
  maxPhotosPerPage: 6, // väliotsikkoryhmät jaetaan tasaisesti 1–6 kuvan sivuille
});

export const CONFIG = {
  ...SPEC,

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

  // Kansi (ylivetokansi): mitat tuotteesta (669 × 264 mm), lisäksi PDF-kannen valinnat
  cover: {
    ...SPEC.cover,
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
