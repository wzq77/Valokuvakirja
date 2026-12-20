// Tallennus selaimen IndexedDB:hen: kirja (book) ja kuvat (painokokoinen JPG + pikkukuva).
import { openDB, type DBSchema } from "idb";
import type { Book } from "../../src/core/types.js";

export type ImageRecord = {
  id: string; // = Photo.id = Photo.file
  name: string; // alkuperäinen tiedostonimi
  size: number; // alkuperäisen koko (tuplien tunnistus)
  full: Blob; // painokoko JPG
  thumb: Blob; // pikkukuva editoriin
};

// Tallennetaan tavutaulukkoina (ArrayBuffer), ei Blobeina: WebKit ei osaa tallentaa Blobeja
// IndexedDB:hen yksityisessä selauksessa ("Error preparing Blob/File data…").
type StoredImage = Omit<ImageRecord, "full" | "thumb"> & { full: ArrayBuffer; thumb: ArrayBuffer };

interface Schema extends DBSchema {
  images: { key: string; value: StoredImage };
  kv: { key: string; value: unknown };
}

const dbp = openDB<Schema>("valokuvakirja", 1, {
  upgrade(db) {
    db.createObjectStore("images", { keyPath: "id" });
    db.createObjectStore("kv");
  },
});

export const emptyBook = (): Book => ({ settings: {}, photos: [], pages: [] });

export async function loadBook(): Promise<Book> {
  return ((await (await dbp).get("kv", "book")) as Book | undefined) ?? emptyBook();
}
export async function saveBook(book: Book) {
  await (await dbp).put("kv", book, "book");
}
// Automaattisesti haetut paikannimet (importer/geo.ts): ne saa korvata, kun käyttäjä nimeää paikan
export async function loadAutoPlaces(): Promise<string[]> {
  return ((await (await dbp).get("kv", "autoPlaces")) as string[] | undefined) ?? [];
}
export async function saveAutoPlaces(names: Iterable<string>) {
  await (await dbp).put("kv", [...names], "autoPlaces");
}
export async function deleteImage(id: string) {
  await (await dbp).delete("images", id);
}
export async function putImage(rec: ImageRecord) {
  const [full, thumb] = await Promise.all([rec.full.arrayBuffer(), rec.thumb.arrayBuffer()]);
  await (await dbp).put("images", { ...rec, full, thumb });
}
export async function getImage(id: string): Promise<ImageRecord | undefined> {
  const r = await (await dbp).get("images", id);
  return r && { ...r, full: new Blob([r.full], { type: "image/jpeg" }), thumb: new Blob([r.thumb], { type: "image/jpeg" }) };
}
export async function imageKeys(): Promise<string[]> {
  return (await dbp).getAllKeys("images");
}
export async function clearAll() {
  const db = await dbp;
  await db.clear("images");
  await db.clear("kv");
}

// Pyydetään selainta säilyttämään tiedot (ei tyhjennetä tilan loppuessa)
export async function persist(): Promise<boolean> {
  try {
    return (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false;
  } catch {
    return false;
  }
}
export async function usage(): Promise<number> {
  try {
    return (await navigator.storage?.estimate?.())?.usage ?? 0;
  } catch {
    return 0;
  }
}
