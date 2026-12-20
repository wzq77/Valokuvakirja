// Kansikuva Kuvatkirjaksi-editoriin: yksi yhtenäinen JPG koko ylivetokannesta
// (takakansi | selkämys | etukansi), mitat CONFIG.cover (669 × 264 mm).
// Käyttö: npx tsx src/coverjpg.ts <takakannen kuva> <etukannen kuva> ["Selkämyksen teksti"]
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import sharp from "sharp";
import { CONFIG } from "./config.js";
import { THEMES } from "./core/themes.js";
import { fontFaceCss, SANS } from "./core/fonts.js";
import { nodeFontUrl } from "./layout.js";

const [backSrc, frontSrc, spineText = "Hiltunen 2026"] = process.argv.slice(2);
if (!backSrc || !frontSrc) {
  console.error('Käyttö: npx tsx src/coverjpg.ts takakansi.jpg etukansi.jpg ["Hiltunen 2026"]');
  process.exit(1);
}

const c = CONFIG.cover;
const theme = THEMES[CONFIG.theme as keyof typeof THEMES] ?? THEMES.galleria;
const W = c.turnIn * 2 + c.panelW * 2 + c.spine; // 669
const H = c.turnIn * 2 + c.panelH; // 264
const DPI = 300;
const px = (mm: number) => Math.round((mm / 25.4) * DPI);
const PHOTO_H = c.panelH - 44; // kuvan korkeus näkyvällä alueella (22 mm väli ylä/ala)
const outDir = path.resolve("out");

// Kääntää kuvan EXIF-suunnan mukaan pystyyn ja pienentää sopivaksi
async function prep(src: string, name: string) {
  const file = path.join(outDir, `_kansi-${name}.jpg`);
  const info = await sharp(src)
    .rotate()
    .resize({ height: Math.round(px(PHOTO_H) * 1.1), withoutEnlargement: true })
    .jpeg({ quality: 92 })
    .toFile(file);
  return { url: pathToFileURL(file).href, ratio: info.width / info.height };
}

await fs.mkdir(outDir, { recursive: true });
const back = await prep(backSrc, "taka");
const front = await prep(frontSrc, "etu");

const frame = theme.frame ?? { pad: 0, padBottom: 0, bg: "#fff", shadow: "none" };
const pad = Math.max(frame.pad, 3);
const panel = (x0: number, p: { url: string; ratio: number }) => {
  const h = PHOTO_H - 2 * pad;
  const w = h * p.ratio;
  const cx = x0 + c.panelW / 2;
  return `<div class="ph" style="left:${cx - w / 2 - pad}mm;top:${c.turnIn + (c.panelH - PHOTO_H) / 2}mm;width:${w}mm;height:${h}mm;padding:${pad}mm">
    <img src="${p.url}"></div>`;
};
const spineX = c.turnIn + c.panelW;

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  ${fontFaceCss(nodeFontUrl)}
  @page { size: ${W}mm ${H}mm; margin: 0 }
  html,body { margin:0; padding:0 }
  .cover { position:relative; width:${W}mm; height:${H}mm; background:${theme.pageBg}; overflow:hidden }
  .ph { position:absolute; background:${frame.bg}; box-shadow:${frame.shadow} }
  .ph img { display:block; width:100%; height:100%; object-fit:cover }
  .spine { position:absolute; left:${spineX}mm; top:0; width:${c.spine}mm; height:${H}mm;
    display:flex; align-items:center; justify-content:center }
  .spine span { writing-mode:vertical-rl; white-space:nowrap;
    font-family:${theme.titleFont ?? SANS}; font-weight:500;
    font-size:15pt; letter-spacing:0.12em; color:${theme.titleColor ?? "#333"} }
</style></head><body><div class="cover">
  ${panel(c.turnIn, back)}
  ${panel(spineX + c.spine, front)}
  <div class="spine"><span>${spineText.replace(/</g, "&lt;")}</span></div>
</div></body></html>`;

const htmlFile = path.join(outDir, "_kansi.html");
await fs.writeFile(htmlFile, html);
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: Math.ceil((W / 25.4) * 96), height: Math.ceil((H / 25.4) * 96) },
  deviceScaleFactor: DPI / 96,
});
await page.goto(pathToFileURL(htmlFile).href);
await page.evaluate(() => document.fonts.ready);
const png = await page.locator(".cover").screenshot({ type: "png" });
await browser.close();

const outFile = path.join(outDir, "kansi.jpg");
await sharp(png)
  .resize(px(W), px(H), { fit: "fill" })
  .withMetadata({ density: DPI })
  .jpeg({ quality: 92, chromaSubsampling: "4:4:4" })
  .toFile(outFile);
console.log(`Valmis: ${outFile} (${px(W)} × ${px(H)} px = ${W} × ${H} mm @ ${DPI} dpi)`);
