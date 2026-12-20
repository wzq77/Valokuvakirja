// Yhden kuvan käsittely: EXIF (aika, GPS), paikannimi (Nominatim + välimuisti) ja painokelpoinen JPG data/img/-kansioon.
// Käyttävät: extract.ts (kaikki kuvat) ja editor.ts (kuvien lisäys selaimesta).
import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import exifr from "exifr";
import sharp from "sharp";
import heicConvert from "heic-convert";
import { CONFIG } from "./config.js";
import type { Photo } from "./types.js";

export const IMG_EXT = [".jpg", ".jpeg", ".heic", ".heif", ".png"];
export const imgDir = path.join(CONFIG.dataDir, "img");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function formatDate(d: Date): string {
  return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
}

// ---- Käänteinen geokoodaus välimuistilla ----
let geoCache: Record<string, string> = {};
const cachePath = path.join(CONFIG.dataDir, "geocache.json");

export async function loadGeoCache() {
  if (existsSync(cachePath)) geoCache = JSON.parse(await fs.readFile(cachePath, "utf8"));
}
export async function saveGeoCache() {
  await fs.writeFile(cachePath, JSON.stringify(geoCache, null, 2));
}
let lastGeo = 0;

export async function placeName(lat: number, lon: number): Promise<string> {
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  if (key in geoCache) return geoCache[key];
  if (!CONFIG.geocode) return "";

  const wait = 1100 - (Date.now() - lastGeo);
  if (wait > 0) await sleep(wait);
  lastGeo = Date.now();

  const url =
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&accept-language=fi` +
    `&lat=${lat}&lon=${lon}`;
  try {
    const res = await fetch(url, { headers: { "User-Agent": CONFIG.geocodeUserAgent } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json: any = await res.json();
    const a = json.address ?? {};
    const local = a.village || a.suburb || a.town || a.hamlet || a.city_district || "";
    const city = a.city || a.municipality || a.town || a.county || "";
    const parts = [local, city].filter((v, i, arr) => v && arr.indexOf(v) === i);
    if (a.country && a.country !== CONFIG.homeCountry) parts.push(a.country);
    const name = parts.join(", ");
    geoCache[key] = name;
    return name;
  } catch (e) {
    console.warn(`  Paikan haku epäonnistui (${key}):`, (e as Error).message);
    return "";
  }
}

// ---- Kuvan käsittely ----
async function toJpegBuffer(src: string): Promise<Buffer> {
  const ext = path.extname(src).toLowerCase();
  const input = await fs.readFile(src);
  if (ext === ".heic" || ext === ".heif") {
    // sharp ei osaa HEIC:iä Windowsilla, joten muunnetaan ensin
    const out = await heicConvert({ buffer: input, format: "JPEG", quality: 0.95 });
    return Buffer.from(out);
  }
  return input;
}

const EXIF_OPTS = { tiff: true, exif: true, gps: true };

// exifr hylkää HEIC-tiedostot, joiden ftyp-laatikko on yli 50 tavua (uudet iPhonet)
// → "Unknown file format". Varalla etsitään Exif-lohko (Exif\0\0 + TIFF-otsake)
// suoraan tiedostosta ja annetaan exifr:lle pelkkä TIFF-data.
async function readMeta(raw: Buffer): Promise<any | null> {
  const direct = await exifr.parse(raw, EXIF_OPTS).catch(() => null);
  if (direct) return direct;
  const marker = Buffer.from("Exif\0\0", "latin1");
  let i = raw.indexOf(marker);
  while (i !== -1) {
    const tiff = raw.subarray(i + marker.length);
    const head = tiff.toString("latin1", 0, 2);
    if (head === "MM" || head === "II") {
      const m = await exifr.parse(tiff, EXIF_OPTS).catch(() => null);
      if (m) return m;
    }
    i = raw.indexOf(marker, i + 1);
  }
  return null;
}

export async function processPhoto(file: string, old?: Photo): Promise<Photo> {
  const src = path.join(CONFIG.photosDir, file);
  const id = file;
  const outName = path.parse(file).name + ".jpg";
  const outPath = path.join(imgDir, outName);

  // Metatiedot alkuperäisestä (exifr osaa myös HEIC:in).
  // Luetaan tiedosto ensin bufferiksi: polulla exifr jättää FileHandlen auki
  // virhetilanteessa, mikä kaataa Node 26:n (ERR_INVALID_STATE).
  const raw = await fs.readFile(src);
  const meta: any = (await readMeta(raw)) ?? {};
  const dateObj: Date | null = meta.DateTimeOriginal ?? meta.CreateDate ?? null;
  const lat: number | null = typeof meta.latitude === "number" ? meta.latitude : null;
  const lon: number | null = typeof meta.longitude === "number" ? meta.longitude : null;

  // Käsitelty JPG: kierto valmiiksi, koko rajattu, sRGB
  if (!existsSync(outPath)) {
    const buf = await toJpegBuffer(src);
    await sharp(buf)
      .rotate()
      .resize(CONFIG.maxImagePx, CONFIG.maxImagePx, { fit: "inside", withoutEnlargement: true })
      .toColourspace("srgb")
      .jpeg({ quality: CONFIG.jpegQuality, mozjpeg: true })
      .toFile(outPath);
  }
  const { width = 1, height = 1 } = await sharp(outPath).metadata();
  const ratio = width / height;
  const orientation = ratio > 1.1 ? "landscape" : ratio < 0.9 ? "portrait" : "square";

  const place = old ? old.place : (lat !== null && lon !== null ? await placeName(lat, lon) : "");

  return {
    id,
    file: `img/${outName}`,
    // Editorissa käsin asetettu aika säilyy; muuten EXIF (tai aiempi arvo, jos EXIF puuttuu)
    date: old?.dateManual ? old.date : dateObj ? dateObj.toISOString() : (old?.date ?? null),
    ...(old?.dateManual ? { dateManual: true } : {}),
    dateText: old ? old.dateText : (dateObj ? formatDate(dateObj) : ""),
    place,
    text: old?.text ?? "",
    ...(old?.section !== undefined ? { section: old.section } : {}),
    ...(old?.sectionEnd ? { sectionEnd: true } : {}),
    ...(old?.removed ? { removed: true } : {}),
    ...(old?.markerFrom ? { markerFrom: old.markerFrom } : {}),
    showMeta: old?.showMeta ?? true,
    fit: old?.fit ?? "cover",
    focus: old?.focus ?? "50% 50%",
    orientation,
    ratio: Math.round(ratio * 10000) / 10000,
    lat,
    lon,
  };
}
