// Tekee kansitiedoston: out/kansi.html ja out/kansi.pdf
// Rakenne vasemmalta: leikkuuvara | taitto | takakansi | selkä | etukansi | taitto | leikkuuvara
// Ajo: npm run cover

import fs from "node:fs/promises";
import path from "node:path";
import { CONFIG } from "./config.js";
import type { Book } from "./types.js";
import { esc, htmlToPdf, toCmyk } from "./pdf.js";

const K = CONFIG.cover;
const W = 2 * K.bleed + 2 * K.turnIn + 2 * K.panelW + K.spine; // 669 + 2×leikkuuvara
const H = 2 * K.bleed + 2 * K.turnIn + K.panelH; // 264 + 2×leikkuuvara

async function main() {
  const book: Book = JSON.parse(await fs.readFile(path.join(CONFIG.dataDir, "book.json"), "utf8"));
  const photo = book.photos.find((p) => p.id === K.coverPhotoId) ?? book.photos[0];

  const edge = K.bleed + K.turnIn; // näkyvän kannen reuna
  const spineX = edge + K.panelW;
  const frontX = spineX + K.spine;
  const safe = 10; // tekstit vähintään 10 mm kannen reunasta

  const html = `<!DOCTYPE html><html lang="fi"><head><meta charset="utf-8"><title>Kansi</title><style>
@page { size: ${W}mm ${H}mm; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { width: ${W}mm; height: ${H}mm; position: relative; overflow: hidden;
       background: ${K.backColor}; color: ${K.textColor};
       font-family: "Segoe UI", "Helvetica Neue", Arial, sans-serif; }
.front { position: absolute; left: ${frontX}mm; top: 0; right: 0; bottom: 0; }
.front img { width: 100%; height: 100%; object-fit: cover; object-position: ${photo?.focus ?? "50% 50%"}; display: block; }
.title { position: absolute; left: ${frontX + safe}mm; width: ${K.panelW - 2 * safe}mm;
         bottom: ${edge + safe + 6}mm; text-shadow: 0 0 6mm rgba(0,0,0,.55); }
.title h1 { font-size: 34pt; font-weight: 600; }
.title p { font-size: 14pt; margin-top: 2mm; }
.spine { position: absolute; left: ${spineX}mm; width: ${K.spine}mm; top: ${edge}mm; height: ${K.panelH}mm;
         display: flex; align-items: center; justify-content: center; }
.spine span { transform: rotate(90deg); white-space: nowrap; font-size: 9pt; letter-spacing: .08em; }
/* Apuviivat vain esikatselussa */
@media screen { .guide { position: absolute; top: 0; bottom: 0; border-left: .2mm dashed #f0f; } }
@media print { .guide { display: none; } }
</style></head><body>
  ${photo ? `<div class="front"><img src="../${CONFIG.dataDir}/${photo.file}" alt=""></div>` : ""}
  <div class="title"><h1>${esc(CONFIG.title)}</h1>${CONFIG.subtitle ? `<p>${esc(CONFIG.subtitle)}</p>` : ""}</div>
  <div class="spine"><span>${esc(CONFIG.title)}</span></div>
  ${[edge, spineX, frontX, frontX + K.panelW].map((x) => `<div class="guide" style="left:${x}mm"></div>`).join("")}
</body></html>`;

  await fs.mkdir(CONFIG.outDir, { recursive: true });
  const htmlPath = path.join(CONFIG.outDir, "kansi.html");
  await fs.writeFile(htmlPath, html);
  console.log(`Kannen esikatselu: ${htmlPath}  (${W} × ${H} mm)`);

  const rgb = path.join(CONFIG.outDir, "kansi_rgb.pdf");
  await htmlToPdf(htmlPath, rgb, W, H);
  await toCmyk(rgb, path.join(CONFIG.outDir, "kansi.pdf"));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
