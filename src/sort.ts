// Järjestää kirjan kuvat aikajärjestykseen ja sivuttaa ne väliotsikoiden mukaan (data/book.json).
// Ajo: npm run sort   – tekstit, paikat ja sivujen otsikot säilyvät. Kuvia ei käsitellä uudelleen.
import fs from "node:fs/promises";
import path from "node:path";
import { CONFIG } from "./config.js";
import { paginate } from "./pages.js";
import type { Book } from "./types.js";

const bookPath = path.join(CONFIG.dataDir, "book.json");
const book: Book = JSON.parse(await fs.readFile(bookPath, "utf8"));

await fs.copyFile(bookPath, bookPath.replace(/\.json$/, ".ennen-jarjestysta.json"));
const photos = book.photos;
const pages = paginate(photos, book.pages);
await fs.writeFile(bookPath, JSON.stringify({ settings: book.settings, photos, pages } satisfies Book, null, 2));

const undated = photos.filter((p) => !p.removed && !p.date).map((p) => p.id);
console.log(`Järjestetty: ${photos.length} kuvaa, ${pages.length} sivua.`);
console.log(`Varmuuskopio: ${bookPath.replace(/\.json$/, ".ennen-jarjestysta.json")}`);
if (pages.length > CONFIG.maxPages)
  console.log(`HUOM: ${pages.length} sivua, maksimi ${CONFIG.maxPages}. Vähennä väliotsikoita (jokainen aloittaa uuden sivun).`);
if (undated.length) console.log(`Ilman päivämäärää (lopussa): ${undated.join(", ")}`);
