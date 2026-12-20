// Selainversion editoritesti Chromiumilla ja WebKitillä: teksti, väliotsikot, loppumerkki,
// päivämäärän muutos (kuva siirtyy), virheellinen pvm, poisto/palautus/lopullinen poisto, säilyvyys.
// Ajo: npm run web:build && npx tsx web/tests/editor.test.ts kuva1 kuva2 kuva3 kuva4 kuva5 (vähintään 5 kuvaa)
// Muuttujat kuten import.test.ts:ssä (BROWSERS, TEST_URL, WEBKIT_PW, WEBKIT_EXE, PHONE=1 = iPhone-kokoinen ikkuna).
import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, webkit, type BrowserType, type Page } from "playwright";

const files = process.argv.slice(2).map((f) => path.resolve(f));
if (files.length < 5) throw new Error("Anna vähintään 5 testikuvaa argumentteina");
const URL_ = process.env.TEST_URL ?? "http://127.0.0.1:4173/";
const server = process.env.TEST_URL ? null : spawn("npx", ["vite", "preview", "--config", "web/vite.config.ts", "--strictPort"], { stdio: "ignore" });

const order = (page: Page) => page.$$eval(".entry", (es) => es.map((e) => (e as HTMLElement).dataset.id!));
const status = (page: Page) => page.textContent("#status");
const entry = (id: string) => `.entry[data-id="${id.replace(/"/g, '\\"')}"]`;

let ok = true;
const check = (name: string, cond: boolean, info = "") => {
  console.log(`  ${cond ? "✓" : "✗"} ${name}${info ? " – " + info : ""}`);
  if (!cond) ok = false;
};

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
    const viewport = process.env.PHONE ? { width: 390, height: 844 } : { width: 1280, height: 900 };
    const ctx = await browser.newContext({ locale: "fi-FI", viewport, hasTouch: !!process.env.PHONE });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("dialog", (d) => d.accept());
    console.log(`\n== ${name}${process.env.PHONE ? " (puhelin)" : ""}`);
    await page.goto(URL_);
    await page.setInputFiles("#fileInput", files);
    await page.waitForFunction(() => /^Lisätty/.test(document.querySelector("#status")?.textContent ?? ""), null, { timeout: 120_000 });
    const ids = await order(page);
    check("kuvat tuotu", ids.length === files.length, `${ids.length} kuvaa`);

    // 1) Teksti
    const t1 = `${entry(ids[0])} [data-k=text]`;
    await page.fill(t1, "Ensimmäinen testiteksti tässä");
    await page.locator(t1).blur();
    await page.waitForFunction(() => document.querySelector("#status")?.textContent === "Tallennettu ✓");
    check("teksti tallennettu", (await page.textContent("#stat"))!.startsWith("1 / "), (await page.textContent("#stat"))!);

    // 2) Väliotsikko kuvasta 2 alkaen
    await page.click(`${entry(ids[1])} .addsec .add`);
    await page.fill(`${entry(ids[1])} .section input`, "Testiotsikko");
    await page.press(`${entry(ids[1])} .section input`, "Tab");
    await page.waitForFunction((sel) => { const t = document.querySelector(sel)?.textContent; return !!t && t !== "uusi"; }, `${entry(ids[1])} .section .info`);
    const secVal = await page.inputValue(`${entry(ids[1])} .section input`);
    check("väliotsikko lisätty", secVal === "Testiotsikko", await page.textContent(`${entry(ids[1])} .section .info`) ?? "");

    // 3) Loppumerkki ennen kuvaa 4
    await page.click(`${entry(ids[3])} .addsec .end`);
    await page.waitForSelector(`${entry(ids[3])} .secend`);
    check("loppumerkki", /Testiotsikko” päättyy/.test((await page.textContent(`${entry(ids[3])} .secend`)) ?? ""));

    // 4) Virheellinen päivämäärä
    const d0 = `${entry(ids[0])} [data-k=dateText]`;
    await page.fill(d0, "31.2.");
    await page.locator(d0).blur();
    await page.waitForFunction(() => document.querySelector("#status")?.className === "err");
    check("virheellinen pvm huomautetaan", /ei tunnistettu/.test((await status(page)) ?? ""));

    // 5) Päivämäärä myöhemmäksi → kuva siirtyy päivättyjen kuvien loppuun (päiväämättömät jäävät viimeisiksi)
    await page.fill(d0, "31.12.2030");
    await page.locator(d0).blur();
    await page.waitForFunction(() => /siirtyi sivulle/.test(document.querySelector("#status")?.textContent ?? ""));
    const o5 = await order(page);
    check("pvm-muutos siirsi kuvan", o5[0] !== ids[0] && o5.indexOf(ids[0]) >= o5.length - 2, (await status(page)) ?? "");

    // 6) Väliotsikollisen kuvan poisto → otsikko siirtyy seuraavalle; palautus → takaisin
    await page.click(`${entry(ids[1])} .remove`);
    await page.waitForSelector(`#removed .item[data-id="${ids[1]}"]`);
    const movedTo = await page.inputValue(`${entry(ids[2])} .section input`).catch(() => "");
    check("poisto: väliotsikko siirtyi seuraavalle", movedTo === "Testiotsikko");
    await page.click(`#removed .item[data-id="${ids[1]}"] .restore`);
    await page.waitForSelector(entry(ids[1]));
    const back = await page.inputValue(`${entry(ids[1])} .section input`).catch(() => "");
    check("palautus: väliotsikko palasi", back === "Testiotsikko" && !(await page.$(`${entry(ids[2])} .section`)));

    // 7) Lopullinen poisto
    await page.click(`${entry(ids[4])} .remove`);
    await page.waitForSelector(`#removed .item[data-id="${ids[4]}"]`);
    await page.click(`#removed .item[data-id="${ids[4]}"] .forever`);
    await page.waitForFunction(() => /lopullisesti/.test(document.querySelector("#status")?.textContent ?? ""));
    check("lopullinen poisto", !(await page.$(`[data-id="${ids[4]}"]`)));

    // 8) Suodatin: vain ilman tekstiä
    await page.check("#onlyEmpty");
    const hidden = await page.$$eval(".entry.hidden", (es) => es.map((e) => (e as HTMLElement).dataset.id));
    check("suodatin piilottaa tekstilliset", hidden.length === 1 && hidden[0] === ids[0]);
    await page.uncheck("#onlyEmpty");

    // 9) Säilyvyys uudelleenlatauksessa
    const before = { order: await order(page), stat: await page.textContent("#stat") };
    await page.reload();
    await page.waitForSelector(".photo");
    const after = { order: await order(page), stat: await page.textContent("#stat") };
    check("säilyi uudelleenlatauksessa",
      JSON.stringify(before) === JSON.stringify(after) &&
      (await page.inputValue(`${entry(ids[0])} [data-k=text]`)) === "Ensimmäinen testiteksti tässä" &&
      (await page.inputValue(`${entry(ids[0])} [data-k=dateText]`)) === "31.12.2030" &&
      !!(await page.$(`${entry(ids[3])} .secend`)),
      `${after.stat}`);
    // 10) Lopullisesti poistettu kuva voidaan tuoda uudelleen
    await page.setInputFiles("#fileInput", files.filter((f) => path.basename(f) === ids[4]));
    await page.waitForFunction(() => /^Lisätty/.test(document.querySelector("#status")?.textContent ?? ""));
    check("poistettu kuva tuotavissa uudelleen", /^Lisätty 1 kuvaa/.test((await status(page)) ?? ""), (await status(page)) ?? "");

    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-${name}.png`, fullPage: false });
    check("ei virheitä konsolissa", !errors.length, errors.join(" / "));
    await browser.close();
  }
} catch (e) {
  console.error(e);
  ok = false;
} finally {
  server?.kill();
}
process.exit(ok ? 0 : 1);
