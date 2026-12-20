// Tarkistaa taiton selaimessa mitaten (ei tee kuvia): mahtuvatko kuvat ja tekstit sivun
// taittoalueelle, vuotaako kuvateksti kehyksen yli ja onko kuvia päällekkäin.
// Ajo: npm run check   (tyyli: THEME=ilta npm run check)
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { CONFIG } from "./config.js";
import { documentHtml } from "./layout.js";
import type { Book, Photo } from "./types.js";

const book: Book = JSON.parse(await fs.readFile(path.join(CONFIG.dataDir, "book.json"), "utf8"));
const byId = new Map<string, Photo>(book.photos.map((p) => [p.id, p]));
const themes = process.env.THEME ? [process.env.THEME] : [CONFIG.theme];

const browser = await chromium.launch();
let problems = 0;
for (const theme of themes) {
  const file = path.resolve(CONFIG.outDir, "_tarkistus.html");
  await fs.writeFile(file, documentHtml(book.pages, byId, "tarkistus", 0, theme));
  const page = await browser.newPage();
  await page.goto(pathToFileURL(file).href, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  // polaroidin tarkoituksellinen kallistus pois mittauksesta
  await page.addStyleTag({ content: "figure { transform: none !important; }" });
  const out = await page.evaluate(() => {
    const mm = 96 / 25.4, tol = 0.3 * mm, msgs: string[] = [];
    document.querySelectorAll("section.page").forEach((s, i) => {
      const c = s.querySelector(".content")?.getBoundingClientRect();
      if (!c) return;
      const figs = [...s.querySelectorAll("figure")];
      const rects = figs.map((f) => f.getBoundingClientRect());
      rects.forEach((f) => {
        const o = Math.max(f.bottom - c.bottom, c.top - f.top, f.right - c.right, c.left - f.left);
        const side = o === f.bottom - c.bottom ? "alareunan" : o === c.top - f.top ? "yläreunan" : "sivureunan";
        if (o > tol) msgs.push(`sivu ${i + 1}: kuva ${(o / mm).toFixed(1)} mm taittoalueen ${side} yli`);
      });
      figs.forEach((f, k) => {
        const cap = f.querySelector("figcaption")?.getBoundingClientRect();
        if (cap && cap.bottom > rects[k].bottom + tol) msgs.push(`sivu ${i + 1}: kuvateksti vuotaa kehyksen yli`);
      });
      for (let a = 0; a < rects.length; a++)
        for (let z = a + 1; z < rects.length; z++) {
          const A = rects[a], Z = rects[z];
          if (Math.min(A.right, Z.right) - Math.max(A.left, Z.left) > 2 * tol && Math.min(A.bottom, Z.bottom) - Math.max(A.top, Z.top) > 2 * tol)
            msgs.push(`sivu ${i + 1}: kuvia päällekkäin`);
        }
    });
    return msgs;
  });
  await page.close();
  await fs.rm(file);
  console.log(`${theme}: ${out.length ? "\n  " + out.join("\n  ") : "kaikki sivut ok"}`);
  problems += out.length;
}
await browser.close();
process.exit(problems ? 1 : 0);
