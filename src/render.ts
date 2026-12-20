// Tekee data/book.json-tiedostosta sisäsivut: out/sivut.html (esikatselu) ja out/sivut.pdf
// Ajo: npm run render

import fs from "node:fs/promises";
import path from "node:path";
import { CONFIG } from "./config.js";
import type { Book, Photo, Page } from "./types.js";
import { htmlToPdf, toCmyk } from "./pdf.js";
import { documentHtml, W, H } from "./layout.js";

const C = CONFIG;

async function main() {
  const book: Book = JSON.parse(await fs.readFile(path.join(C.dataDir, "book.json"), "utf8"));
  const byId = new Map(book.photos.map((p) => [p.id, p]));

  // Täytä sivumäärä vähintään minimiin ja parilliseksi tyhjillä sivuilla
  const pages: (Page | null)[] = [...book.pages];
  while (pages.length < C.minPages || pages.length % 2 !== 0) pages.push(null);
  if (pages.length > C.maxPages) {
    console.warn(`HUOM: ${pages.length} sivua, maksimi ${C.maxPages}. Yhdistä sivuja book.json:ssa.`);
  }
  const blanks = pages.length - book.pages.length;

  const html = documentHtml(pages, byId, `${C.title} – sivut`);

  await fs.mkdir(C.outDir, { recursive: true });
  const htmlPath = path.join(C.outDir, "sivut.html");
  await fs.writeFile(htmlPath, html);
  console.log(`Esikatselu: ${htmlPath}  (${pages.length} sivua${blanks ? `, joista ${blanks} tyhjää` : ""})`);

  const rgb = path.join(C.outDir, "sivut_rgb.pdf");
  await htmlToPdf(htmlPath, rgb, W, H);
  await toCmyk(rgb, path.join(C.outDir, "sivut.pdf"));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
