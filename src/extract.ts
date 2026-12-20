// Lukee kuvat, hakee ottoajan ja paikan, tekee painokelpoiset JPG:t ja data/book.json-tiedoston.
// Ajo: npm run extract   (turvallinen ajaa uudelleen – muokkaamasi tekstit säilyvät)

import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { CONFIG } from "./config.js";
import type { Book, Photo } from "./types.js";
import { paginate } from "./pages.js";
import { IMG_EXT, imgDir, loadGeoCache, processPhoto, saveGeoCache } from "./photo.js";

const bookPath = path.join(CONFIG.dataDir, "book.json");

async function main() {
  await fs.mkdir(imgDir, { recursive: true });
  await loadGeoCache();

  const oldBook: Book | null = existsSync(bookPath) ? JSON.parse(await fs.readFile(bookPath, "utf8")) : null;
  const oldById = new Map(oldBook?.photos.map((p) => [p.id, p]) ?? []);

  const files = (await fs.readdir(CONFIG.photosDir)).filter((f) => IMG_EXT.includes(path.extname(f).toLowerCase()));
  console.log(`Löytyi ${files.length} kuvaa kansiosta ${CONFIG.photosDir}/`);

  const photos: Photo[] = [];
  for (const [i, f] of files.entries()) {
    process.stdout.write(`[${i + 1}/${files.length}] ${f}\n`);
    photos.push(await processPhoto(f, oldById.get(f)));
    await saveGeoCache();
  }

  // Aikajärjestys + sivutus väliotsikoiden mukaan (src/pages.ts)
  const pages = paginate(photos, oldBook?.pages ?? []);

  await fs.writeFile(bookPath, JSON.stringify({ settings: oldBook?.settings, photos, pages } satisfies Book, null, 2));

  console.log(`\nValmis: ${bookPath}`);
  const removed = photos.filter((p) => p.removed).length;
  console.log(`Kuvia ${photos.length - removed}${removed ? ` (+ ${removed} poistettua)` : ""}, sivuja ${pages.length} (sallittu ${CONFIG.minPages}–${CONFIG.maxPages}).`);
  const noDate = photos.filter((p) => !p.removed && !p.date).length;
  const noPlace = photos.filter((p) => !p.removed && !p.place).length;
  if (noDate) console.log(`  ${noDate} kuvalta puuttuu päivämäärä`);
  if (noPlace) console.log(`  ${noPlace} kuvalta puuttuu paikka (sijaintitieto puuttui kuvasta?)`);
  if (pages.length > CONFIG.maxPages) console.log(`  HUOM: liikaa sivuja – nosta photosPerPage tai yhdistä sivuja.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
