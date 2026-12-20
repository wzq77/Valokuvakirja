// Yhden sivun JPG (painotarkkuus) editorin "Tee sivu" -napille.
// Sama tulos kuin npm run images tekee sivulle: out/sivut-jpg/sivu-NNN.jpg, 300 dpi, leikkuuvara mukana.
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Browser } from "playwright";
import sharp from "sharp";
import { CONFIG } from "./config.js";
import { documentHtml, W, H } from "./layout.js";
import type { Book } from "./types.js";

export const DPI = 300;
export const SCALE = DPI / 96; // CSS-pikseli = 1/96 tuumaa
export const mmToPx = (mm: number) => Math.round((mm / 25.4) * DPI);
export const pageWpx = mmToPx(W);
export const pageHpx = mmToPx(H);
export const pageDir = path.join(CONFIG.outDir, "sivut-jpg");
export const pageFile = (index: number) => path.join(pageDir, `sivu-${String(index + 1).padStart(3, "0")}.jpg`);

export const jpeg = (s: sharp.Sharp) =>
  s.withMetadata({ density: DPI }).jpeg({ quality: 92, chromaSubsampling: "4:4:4", mozjpeg: true });

// Selain pidetään auki editorin ajan, jotta seuraava sivu valmistuu nopeasti
let browser: Promise<Browser> | null = null;
const getBrowser = () => (browser ??= chromium.launch());
export async function closeBrowser() {
  if (browser) (await browser).close().catch(() => {});
  browser = null;
}

// themeName: valinnainen tyyli (oletus CONFIG.theme); outFile: valinnainen tiedostopolku (oletus out/sivut-jpg/sivu-NNN.jpg)
export async function renderPageJpg(book: Book, index: number, themeName?: string, outFile?: string): Promise<string> {
  const pg = book.pages[index];
  if (!pg) throw new Error(`Sivua ${index + 1} ei ole`);
  const byId = new Map(book.photos.map((p) => [p.id, p]));

  // HTML out/-kansioon, jotta kuvapolut (../data/img/...) toimivat kuten sivut.html:ssä
  await fs.mkdir(pageDir, { recursive: true });
  const htmlPath = path.join(CONFIG.outDir, "_sivu-esikatselu.html");
  await fs.writeFile(htmlPath, documentHtml([pg], byId, `Sivu ${index + 1}`, index, themeName));

  const ctx = await (await getBrowser()).newContext({ deviceScaleFactor: SCALE, viewport: { width: 1400, height: 1000 } });
  try {
    const page = await ctx.newPage();
    await page.goto(pathToFileURL(path.resolve(htmlPath)).href, { waitUntil: "load" });
    await page.emulateMedia({ media: "print" });
    await page.evaluate(async () => {
      await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
      await document.fonts.ready;
    });
    const png = await page.locator("section.page").first().screenshot({ type: "png", animations: "disabled" });
    const file = outFile ?? pageFile(index);
    await jpeg(sharp(png).resize(pageWpx, pageHpx, { fit: "fill" })).toFile(file);
    return file;
  } finally {
    await ctx.close();
  }
}

// ---- Kaikki sivut kerralla (editorin "Tee kaikki sivut" ja npm run images) ----
export const spreadDir = path.join(CONFIG.outDir, "aukeamat-jpg");
export const allHtmlPath = path.join(CONFIG.outDir, "sivut.html");

// Sivumäärä vähintään minimiin ja parilliseksi tyhjillä sivuilla (kuten render.ts)
export function paddedPages(book: Book) {
  const pages: (Book["pages"][number] | null)[] = [...book.pages];
  while (pages.length < CONFIG.minPages || pages.length % 2 !== 0) pages.push(null);
  return pages;
}

export type AllResult = { pages: number; blanks: number; spreads: number; seconds: number };

// Tekee out/sivut.html, out/sivut-jpg/sivu-NNN.jpg (kaikki sivut) ja out/aukeamat-jpg/ (aukeamat).
// Vanhat kuvat poistetaan ensin, jotta kansioon ei jää ylimääräisiä sivuja.
export async function renderAllPages(book: Book, onProgress?: (done: number, total: number) => void): Promise<AllResult> {
  const t0 = Date.now();
  const byId = new Map(book.photos.map((p) => [p.id, p]));
  const pages = paddedPages(book);
  await fs.mkdir(CONFIG.outDir, { recursive: true });
  await fs.writeFile(allHtmlPath, documentHtml(pages, byId, `${CONFIG.title} – sivut`));
  await fs.rm(pageDir, { recursive: true, force: true });
  await fs.rm(spreadDir, { recursive: true, force: true });
  await fs.mkdir(pageDir, { recursive: true });
  await fs.mkdir(spreadDir, { recursive: true });

  const ctx = await (await getBrowser()).newContext({ deviceScaleFactor: SCALE, viewport: { width: 1400, height: 1000 } });
  const files: string[] = [];
  try {
    const page = await ctx.newPage();
    await page.goto(pathToFileURL(path.resolve(allHtmlPath)).href, { waitUntil: "load" });
    await page.emulateMedia({ media: "print" });
    await page.evaluate(async () => {
      await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
      await document.fonts.ready;
    });
    const sections = page.locator("section.page");
    const count = await sections.count();
    for (let i = 0; i < count; i++) {
      const png = await sections.nth(i).screenshot({ type: "png", animations: "disabled" });
      const file = pageFile(i);
      await jpeg(sharp(png).resize(pageWpx, pageHpx, { fit: "fill" })).toFile(file);
      files.push(file);
      onProgress?.(i + 1, count);
    }
  } finally {
    await ctx.close();
  }

  // Aukeamat: sivu 1 on yksin oikealla, sitten 2–3, 4–5, ... ja viimeinen parillinen yksin vasemmalla.
  // Leikkuuvara vain ulkoreunoilla: vasemmasta sivusta pois oikea (sisä)reuna, oikeasta vasen.
  const bleedPx = mmToPx(CONFIG.bleed);
  const innerW = pageWpx - bleedPx;
  let spreads = 0;
  for (let left = 2; left + 1 <= files.length; left += 2) {
    const right = left + 1;
    const l = await sharp(files[left - 1]).extract({ left: 0, top: 0, width: innerW, height: pageHpx }).toBuffer();
    const r = await sharp(files[right - 1]).extract({ left: bleedPx, top: 0, width: innerW, height: pageHpx }).toBuffer();
    const name = `aukeama-${String(left).padStart(2, "0")}-${String(right).padStart(2, "0")}.jpg`;
    await jpeg(
      sharp({ create: { width: innerW * 2, height: pageHpx, channels: 3, background: "#ffffff" } }).composite([
        { input: l, left: 0, top: 0 },
        { input: r, left: innerW, top: 0 },
      ]),
    ).toFile(path.join(spreadDir, name));
    spreads++;
  }
  return { pages: files.length, blanks: pages.length - book.pages.length, spreads, seconds: (Date.now() - t0) / 1000 };
}
