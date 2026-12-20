// Tekee taitetuista sivuista JPG-kuvat Kuvatkirjaksi-editoriin tuotavaksi.
//   out/sivut.html                       esikatselu
//   out/sivut-jpg/sivu-001.jpg ...       yksittäiset sivut (leikkuuvaroineen)
//   out/aukeamat-jpg/aukeama-02-03.jpg   aukeamat (vasen + oikea sivu, leikkuuvara vain ulkoreunoilla)
// Ajo: npm run images   (sama kuin editorin "Tee kaikki sivut")

import fs from "node:fs/promises";
import path from "node:path";
import { CONFIG } from "./config.js";
import { closeBrowser, pageDir, pageHpx, pageWpx, renderAllPages, spreadDir } from "./pagejpg.js";
import type { Book } from "./types.js";

async function main() {
  const book: Book = JSON.parse(await fs.readFile(path.join(CONFIG.dataDir, "book.json"), "utf8"));
  const r = await renderAllPages(book, (done, total) => process.stdout.write(`\rSivut: ${done}/${total}`));
  await closeBrowser();
  console.log(`\n  ${pageDir}  (${r.pages} sivua${r.blanks ? `, joista ${r.blanks} tyhjää` : ""}, ${pageWpx} × ${pageHpx} px @ 300 dpi)`);
  console.log(`  ${spreadDir}  (${r.spreads} aukeamaa)`);
  console.log(`  Sivu 1${r.pages % 2 === 0 ? ` ja sivu ${r.pages}` : ""} ovat yksittäisiä – käytä niille sivut-jpg-kuvia.`);
  console.log(`  Valmis ${r.seconds.toFixed(0)} s.`);
  if (r.pages > CONFIG.maxPages) console.log(`  HUOM: ${r.pages} sivua, maksimi ${CONFIG.maxPages}.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
