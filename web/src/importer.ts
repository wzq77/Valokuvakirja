// Kuvan tuonti selaimessa: EXIF (aika, GPS), HEIC-muunnos tarvittaessa, painokoon JPG ja pikkukuva.
import exifr from "exifr";
import { exifTiffBlocks, newPhoto } from "../../src/core/photo.js";
import type { Photo } from "../../src/core/types.js";
import type { ImageRecord } from "./db.js";
import { placeName } from "./geo.js";

export const MAX_PX = 3600; // pitkä sivu (≈300 ppi koko sivun leveydellä), kuten Mac-versiossa
const THUMB_PX = 480;
const EXIF_OPTS = { tiff: true, exif: true, gps: true };

export const isImageFile = (f: File) => f.type.startsWith("image/") || /\.(jpe?g|png|hei[cf])$/i.test(f.name);
const isHeic = (f: File) => /hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name);

type Meta = { DateTimeOriginal?: Date; CreateDate?: Date; latitude?: number; longitude?: number };

async function readMeta(buf: ArrayBuffer): Promise<Meta> {
  const direct = await exifr.parse(buf, EXIF_OPTS).catch(() => null);
  if (direct) return direct;
  for (const tiff of exifTiffBlocks(new Uint8Array(buf))) {
    const m = await exifr.parse(tiff.slice(), EXIF_OPTS).catch(() => null);
    if (m) return m;
  }
  return {};
}

// Kuvan purku: selain itse (Safari osaa myös HEIC:n), muuten HEIC-dekooderi libheif (WebAssembly,
// sama kuin Mac-versiossa; ladataan vain tarvittaessa). libheif kääntää kuvan valmiiksi oikein päin.
async function decode(file: File, buf: ArrayBuffer): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch (e) {
    if (!isHeic(file)) throw e;
    const { default: heicDecode } = await import("heic-decode");
    const { width, height, data } = await heicDecode({ buffer: new Uint8Array(buf) });
    return createImageBitmap(new ImageData(data, width, height));
  }
}

async function toJpeg(bmp: ImageBitmap, maxPx: number, quality: number) {
  const s = Math.min(1, maxPx / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * s)), h = Math.max(1, Math.round(bmp.height * s));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, w, h);
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("toBlob"))), "image/jpeg", quality));
  c.width = c.height = 0; // vapautetaan muisti heti (tärkeää puhelimissa)
  return { blob, w, h };
}

// Yksilöllinen id tiedostonimestä: "IMG_1.HEIC", "IMG_1 (2).HEIC"…
export function uniqueId(name: string, taken: Set<string>): string {
  if (!taken.has(name)) return name;
  const m = name.match(/^(.*?)(\.[^.]*)?$/)!;
  for (let i = 2; ; i++) {
    const id = `${m[1]} (${i})${m[2] ?? ""}`;
    if (!taken.has(id)) return id;
  }
}

export async function importFile(file: File, id: string, homeCountry: string): Promise<{ photo: Photo; image: ImageRecord }> {
  const buf = await file.arrayBuffer();
  const meta = await readMeta(buf);
  const date = meta.DateTimeOriginal ?? meta.CreateDate ?? null;
  const lat = typeof meta.latitude === "number" ? meta.latitude : null;
  const lon = typeof meta.longitude === "number" ? meta.longitude : null;

  const bmp = await decode(file, buf);
  try {
    const full = await toJpeg(bmp, MAX_PX, 0.9);
    const thumb = await toJpeg(bmp, THUMB_PX, 0.8);
    const place = lat !== null && lon !== null ? await placeName(lat, lon, homeCountry).catch(() => "") : "";
    const photo = newPhoto({ id, file: id, date: date instanceof Date && !isNaN(+date) ? date : null, lat, lon, ratio: full.w / full.h, place });
    return { photo, image: { id, name: file.name, size: file.size, full: full.blob, thumb: thumb.blob } };
  } finally {
    bmp.close();
  }
}
