// Kuvan tietojen apufunktiot ilman Node-riippuvuuksia (Mac-versio ja selainversio).
import type { Photo } from "./types.js";

export const formatDate = (d: Date) => `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;

export const orientationOf = (ratio: number): Photo["orientation"] =>
  ratio > 1.1 ? "landscape" : ratio < 0.9 ? "portrait" : "square";

// exifr hylkää HEIC-tiedostot, joiden ftyp-laatikko on yli 50 tavua (uudet iPhonet)
// → "Unknown file format". Varalla etsitään Exif-lohkot (Exif\0\0 + TIFF-otsake "MM"/"II")
// suoraan tiedostosta; exifr:lle annetaan pelkkä TIFF-data.
export function* exifTiffBlocks(raw: Uint8Array): Generator<Uint8Array> {
  const m = [0x45, 0x78, 0x69, 0x66, 0, 0]; // "Exif\0\0"
  for (let i = 0; i + m.length + 2 <= raw.length; i++) {
    if (raw[i] !== 0x45) continue;
    let ok = true;
    for (let k = 1; k < m.length && ok; k++) ok = raw[i + k] === m[k];
    if (!ok) continue;
    const a = raw[i + 6], b = raw[i + 7];
    if ((a === 0x4d && b === 0x4d) || (a === 0x49 && b === 0x49)) yield raw.subarray(i + 6);
  }
}

// Uuden kuvan tiedot (oletusarvot) EXIF-tiedoista
export function newPhoto(f: {
  id: string;
  file: string;
  date: Date | null;
  lat: number | null;
  lon: number | null;
  ratio: number;
  place?: string;
}): Photo {
  return {
    id: f.id,
    file: f.file,
    date: f.date ? f.date.toISOString() : null,
    dateText: f.date ? formatDate(f.date) : "",
    place: f.place ?? "",
    text: "",
    showMeta: true,
    fit: "cover",
    focus: "50% 50%",
    orientation: orientationOf(f.ratio),
    ratio: Math.round(f.ratio * 10000) / 10000,
    lat: f.lat,
    lon: f.lon,
  };
}
