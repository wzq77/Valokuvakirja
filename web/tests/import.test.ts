// Selainversion tuontitesti Chromiumilla ja WebKitillä (Safarin moottori).
// Ajo: npm run web:build && npx tsx web/tests/import.test.ts kuva1.HEIC kuva2.JPG …
// Käynnistää vite previewn itse ja sammuttaa sen lopuksi. BROWSERS=chromium tai webkit rajaa.
// macOS 14: Playwrightin uusin versio ei enää tue macOS 14:n jäädytettyä WebKitiä (2251) →
// WEBKIT_PW=<polku playwright-core@1.58.2:een> WEBKIT_EXE=<…/webkit_mac14_arm64_special-2251/pw_run.sh>
import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, webkit, type BrowserType } from "playwright";

const files = process.argv.slice(2).map((f) => path.resolve(f));
if (!files.length) throw new Error("Anna testikuvat argumentteina");
const URL_ = process.env.TEST_URL ?? "http://127.0.0.1:4173/";

// TEST_URL annettu → testataan julkaistua sivua, paikallista palvelinta ei käynnistetä
const server = process.env.TEST_URL ? null : spawn("npx", ["vite", "preview", "--config", "web/vite.config.ts", "--strictPort"], { stdio: "ignore" });
let ok = true;
try {
  for (let i = 0; i < 60; i++) {
    if (await fetch(URL_).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  const only = process.env.BROWSERS?.split(",");
  for (const [name, type] of ([["chromium", chromium], ["webkit", webkit]] as [string, BrowserType][]).filter(([n]) => !only || only.includes(n))) {
    const browser = name === "webkit" && process.env.WEBKIT_PW
      ? await (await import(pathToFileURL(path.join(process.env.WEBKIT_PW, "index.mjs")).href)).webkit.launch({ executablePath: process.env.WEBKIT_EXE })
      : await type.launch();
    const ctx = await browser.newContext({ locale: "fi-FI", viewport: { width: 1280, height: 4000 } }); // korkea: kaikki pikkukuvat latautuvat
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto(URL_);
    const t0 = Date.now();
    await page.setInputFiles("#fileInput", files);
    await page.waitForFunction(() => /^Lisätty/.test(document.querySelector("#status")?.textContent ?? ""), null, { timeout: 120_000 })
      .catch(async (e) => { console.log(`${name}: aikakatkaisu, tila: ${await page.textContent("#status")} | ${errors.join(" / ")}`); throw e; });
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    const status = await page.textContent("#status");
    const read = () => page.$$eval(".photo", (cs) => cs.map((c) => ({
      id: c.querySelector(".name")?.textContent, d: (c.querySelector("[data-k=dateText]") as HTMLInputElement).value,
      pl: (c.querySelector("[data-k=place]") as HTMLInputElement).value,
      thumb: (c.querySelector("img") as HTMLImageElement).naturalWidth,
    })));
    await page.waitForTimeout(500);
    const cards = await read();
    // säilyykö uudelleenlatauksessa + tuplan ohitus
    await page.reload();
    await page.waitForSelector(".photo");
    await page.waitForTimeout(500);
    const after = await read();
    await page.setInputFiles("#fileInput", files.slice(0, 1));
    await page.waitForFunction(() => /^Lisätty/.test(document.querySelector("#status")?.textContent ?? ""));
    const dup = await page.textContent("#status");
    const stat = await page.textContent("#stat");
    console.log(`\n== ${name}: ${status} (${secs} s) | uudelleen: ${dup} | ${stat}`);
    for (const c of cards) console.log(`  ${c.id?.padEnd(42)} ${c.d?.padEnd(12)} ${c.pl?.padEnd(28)} pikkukuva ${c.thumb}px`);
    const persisted = after.length === cards.length && after.every((c) => c.thumb > 0);
    console.log(`  säilyi uudelleenlatauksessa: ${persisted ? "kyllä" : "EI"}${errors.length ? " | virheet: " + errors.join(" / ") : ""}`);
    if (!persisted || errors.length || cards.length !== files.length || !/oli jo kirjassa/.test(dup ?? "")) ok = false;
    await browser.close();
  }
} finally {
  server?.kill();
}
process.exit(ok ? 0 : 1);
