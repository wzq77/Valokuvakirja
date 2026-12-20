// Yhteiset apurit: HTML -> PDF (Playwright) ja valinnainen CMYK-muunnos (Ghostscript)

import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function htmlToPdf(htmlPath: string, pdfPath: string, wMm: number, hMm: number) {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(pathToFileURL(path.resolve(htmlPath)).href, { waitUntil: "load" });
  await page.evaluate(async () => {
    await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
    await document.fonts.ready;
  });
  await page.pdf({
    path: pdfPath,
    width: `${wMm}mm`,
    height: `${hMm}mm`,
    printBackground: true,
    preferCSSPageSize: true,
    margin: { top: "0", right: "0", bottom: "0", left: "0" },
  });
  await browser.close();
}

// Kuvatkirjaksi.fi pyytää CMYK-PDF:n (ISO Coated v2). Jos Ghostscript ja ICC-profiili löytyvät,
// tehdään muunnos. Muuten jätetään RGB-PDF ja muistutetaan kysymään asiakaspalvelulta.
const ICC = path.join("icc", "ISOcoated_v2_eci.icc");
const GS = process.platform === "win32" ? "gswin64c" : "gs";

export async function toCmyk(rgbPdf: string, finalPdf: string) {
  if (!existsSync(ICC)) {
    await fs.copyFile(rgbPdf, finalPdf);
    console.log(`  (RGB) ${finalPdf} – CMYK-muunnos ohitettu: profiilia ${ICC} ei löytynyt.`);
    return;
  }
  const args = [
    "-dSAFER", "-dBATCH", "-dNOPAUSE", "-dQUIET",
    "-sDEVICE=pdfwrite",
    "-dCompatibilityLevel=1.3",
    "-dPDFSETTINGS=/prepress",
    "-dAutoRotatePages=/None",
    "-sColorConversionStrategy=CMYK",
    "-sProcessColorModel=DeviceCMYK",
    `-sOutputICCProfile=${ICC}`,
    `-sOutputFile=${finalPdf}`,
    rgbPdf,
  ];
  const r = spawnSync(GS, args, { stdio: "inherit" });
  if (r.error || r.status !== 0) {
    await fs.copyFile(rgbPdf, finalPdf);
    console.log(`  (RGB) ${finalPdf} – Ghostscriptiä (${GS}) ei voitu ajaa, jätettiin RGB-versio.`);
  } else {
    console.log(`  (CMYK) ${finalPdf}`);
  }
}
