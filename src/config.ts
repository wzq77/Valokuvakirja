// Mac-version (Node) asetukset. Kirjan mitat tulevat tuoteprofiilista (src/core/spec.ts),
// tässä vain tämän kirjan valinnat ja Node-version omat asetukset.

import { existsSync, readFileSync } from "node:fs";
import { specFromSettings, DEFAULT_TITLE, type BookSettings } from "./core/spec.js";

// Tutut paikat (kotiosoitteet) ovat erillisessä tiedostossa, joka ei mene gittiin.
// Malli: known-places.example.json
const KNOWN_PLACES_FILE = "known-places.json";
const knownPlaces: string[] = existsSync(KNOWN_PLACES_FILE)
  ? JSON.parse(readFileSync(KNOWN_PLACES_FILE, "utf8"))
  : [];

// Kirjan asetukset tulevat projektitiedostosta data/book.json ("settings": nimi, tuote, tyyli,
// kuvia/sivu, marginaalit…); puuttuvat = oletukset (src/core/spec.ts DEFAULT_OPTIONS).
// Muutos book.jsoniin tulee voimaan, kun komento tai editori käynnistetään uudelleen.
const BOOK_FILE = "data/book.json";
export const SETTINGS: BookSettings = existsSync(BOOK_FILE) ? (JSON.parse(readFileSync(BOOK_FILE, "utf8")).settings ?? {}) : {};

// Ympäristömuuttuja BALANCE (0–1) ohittaa taiton tasapainon kokeiluja varten
export const SPEC = specFromSettings(SETTINGS, process.env.BALANCE ? { balance: Number(process.env.BALANCE) } : {});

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

  title: SETTINGS.title ?? DEFAULT_TITLE,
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
