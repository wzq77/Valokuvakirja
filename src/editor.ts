// Kevyt selainkäyttöliittymä kuvatekstien muokkaamiseen.
// Ajo: npm run edit   → avaa http://localhost:4321
// Muutokset tallentuvat suoraan data/book.json-tiedostoon (automaattisesti, kun kentästä poistutaan).
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { exec, execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { CONFIG } from "./config.js";
import { paginate } from "./pages.js";
import { IMG_EXT, imgDir, loadGeoCache, processPhoto, saveGeoCache } from "./photo.js";
import { closeBrowser, pageFile, pageHpx, pageWpx, renderAllPages, renderPageJpg, spreadDir } from "./pagejpg.js";
import type { Book, Photo } from "./types.js";

const PORT = 4321;
const dataDir = path.resolve(CONFIG.dataDir);
const outDir = path.resolve(CONFIG.outDir);
const bookPath = path.join(dataDir, "book.json");

const readBook = async (): Promise<Book> => JSON.parse(await fs.readFile(bookPath, "utf8"));
const writeBook = async (book: Book) => {
  const tmp = bookPath + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(book, null, 2));
  await fs.rename(tmp, bookPath); // atominen: book.json ei jää koskaan puolikkaaksi
};

// Tallennukset jonoon, ettei kaksi samanaikaista tallennusta kirjoita toistensa päälle
let queue: Promise<unknown> = Promise.resolve();
const serial = <T>(fn: () => Promise<T>): Promise<T> => {
  const p = queue.then(fn, fn);
  queue = p.catch(() => {});
  return p;
};

// ---- Muokattu paikannimi myös saman paikan muihin kuviin ----
const NEAR_M = 100; // kuinka lähellä esimerkkikuvaa otetut kuvat saavat saman paikan

const distM = (a: Photo, b: Photo) => {
  const r = Math.PI / 180;
  const x = (b.lon! - a.lon!) * r * Math.cos(((a.lat! + b.lat!) / 2) * r);
  const y = (b.lat! - a.lat!) * r;
  return Math.hypot(x, y) * 6371e3;
};

// Automaattisesti haetut paikannimet (geocache) saa korvata; käsin kirjoitettuihin ei kosketa.
async function autoNames(): Promise<Set<string>> {
  const cache = await fs.readFile(path.join(dataDir, "geocache.json"), "utf8").catch(() => "{}");
  return new Set(Object.values(JSON.parse(cache) as Record<string, string>));
}

// Ehdokkaat uudelle paikannimelle:
//  1) kuvat, joilla on sama vanha nimi kuin muokatulla kuvalla oli (prev), esim. kaikki "Haaga, Helsinki"
//  2) ≤ NEAR_M päässä otetut kuvat, joiden paikka on tyhjä tai automaattisesti haettu
// Lähellä olevat, käsin nimetyt (eri nimi kuin prev) jätetään ennalleen → "kept".
async function nearby(book: Book, id: string, prev = "") {
  const ex = book.photos.find((x) => x.id === id);
  if (!ex || !ex.place.trim()) return { ex, replace: [] as Photo[], kept: [] as Photo[] };
  const auto = await autoNames();
  const hasPos = ex.lat != null && ex.lon != null;
  const replace: Photo[] = [];
  const kept: Photo[] = [];
  for (const p of book.photos) {
    if (p.id === id || p.place === ex.place) continue;
    if (prev.trim() && p.place === prev) { replace.push(p); continue; }
    if (!hasPos || p.lat == null || p.lon == null || distM(ex, p) > NEAR_M) continue;
    (!p.place.trim() || auto.has(p.place) ? replace : kept).push(p);
  }
  return { ex, replace, kept };
}

// Päivämääräkentän tulkinta: "24.12.2025", "24.12." (vuosi ennallaan), "24.12.2025 18.30" / "klo 18:30".
// Kellonaika säilyy entisenä, jos sitä ei anneta (järjestys saman päivän sisällä pysyy). null = ei tulkittavissa.
function parseFiDate(s: string, old: Date | null): Date | null {
  const m = s.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})?(?:\s+(?:klo\s+)?(\d{1,2})[.:](\d{2}))?$/);
  if (!m) return null;
  const [, d, mo, y, hh, mm] = m;
  if (!y && !old) return null;
  const year = y ? Number(y) : old!.getFullYear();
  const dt = new Date(
    year, Number(mo) - 1, Number(d),
    hh ? Number(hh) : old ? old.getHours() : 12,
    mm ? Number(mm) : old ? old.getMinutes() : 0,
    hh ? 0 : old ? old.getSeconds() : 0,
  );
  if (dt.getMonth() !== Number(mo) - 1 || dt.getDate() !== Number(d)) return null; // esim. 31.2.
  return dt;
}

// ---- Kuvien lisäys ----
const photosDir = path.resolve(CONFIG.photosDir);
const MAX_UPLOAD = 200 * 1024 * 1024;

async function rawBody(req: http.IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_UPLOAD) throw new Error("Tiedosto on liian suuri (yli 200 Mt)");
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

// Vapaa tiedostonimi: sama perusnimi ei saa olla jo käytössä (myös eri päätteellä,
// koska käsitelty kuva on data/img/<perusnimi>.jpg). Esim. IMG_0001 (2).HEIC
async function freeName(name: string): Promise<string> {
  const { name: base, ext } = path.parse(name);
  const taken = new Set((await fs.readdir(photosDir)).map((f) => path.parse(f).name.toLowerCase()));
  let b = base;
  for (let n = 2; taken.has(b.toLowerCase()) || existsSync(path.join(imgDir, b + ".jpg")); n++) b = `${base} (${n})`;
  return b + ext;
}

// "Tee kaikki sivut" -ajon tila
const allJob: { running: boolean; done: number; total: number; error: string | null; result: unknown } =
  { running: false, done: 0, total: 0, error: null, result: null };

const PHOTO_FIELDS = ["dateText", "place", "text", "showMeta"] as const;

async function body(req: http.IncomingMessage): Promise<any> {
  let s = "";
  for await (const c of req) s += c;
  return JSON.parse(s || "{}");
}

const send = (res: http.ServerResponse, code: number, data: unknown, type = "application/json") => {
  res.writeHead(code, { "Content-Type": type });
  res.end(typeof data === "string" || Buffer.isBuffer(data) ? data : JSON.stringify(data));
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://localhost");

    if (req.method === "GET" && url.pathname === "/") return send(res, 200, HTML, "text/html; charset=utf-8");

    if (req.method === "GET" && url.pathname === "/api/book") return send(res, 200, await readBook());
    if (req.method === "GET" && url.pathname === "/api/places") return send(res, 200, CONFIG.knownPlaces ?? []);
    if (req.method === "GET" && url.pathname === "/api/limits")
      return send(res, 200, {
        minPages: CONFIG.minPages, maxPages: CONFIG.maxPages,
        page: { w: CONFIG.pageW + 2 * CONFIG.bleed, h: CONFIG.pageH + 2 * CONFIG.bleed, bleed: CONFIG.bleed },
      });

    // { index }: tee sivun JPG (out/sivut-jpg/sivu-NNN.jpg) painotarkkuudella
    if (req.method === "POST" && url.pathname === "/api/render-page") {
      const { index } = await body(req);
      const book = await readBook();
      const t0 = Date.now();
      const file = await renderPageJpg(book, Number(index));
      console.log(`Sivu ${Number(index) + 1}: ${path.relative(process.cwd(), file)} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
      return send(res, 200, {
        url: "/out/" + path.relative(outDir, file).split(path.sep).map(encodeURIComponent).join("/") + "?t=" + Date.now(),
        name: path.basename(file), w: pageWpx, h: pageHpx,
      });
    }

    // Kaikki sivut kerralla: POST käynnistää taustalla, GET kertoo edistymisen
    if (url.pathname === "/api/render-all") {
      if (req.method === "POST") {
        if (allJob.running) return send(res, 409, { error: "Sivuja tehdään jo" });
        Object.assign(allJob, { running: true, done: 0, total: 0, error: null, result: null });
        const book = await readBook();
        console.log("Tehdään kaikki sivut…");
        renderAllPages(book, (done, total) => Object.assign(allJob, { done, total }))
          .then((r) => { allJob.result = r; console.log(`Valmis: ${r.pages} sivua, ${r.spreads} aukeamaa (${r.seconds.toFixed(0)} s)`); })
          .catch((e) => { allJob.error = e?.message ?? String(e); console.error(e); })
          .finally(() => { allJob.running = false; });
        return send(res, 200, { started: true });
      }
      return send(res, 200, allJob);
    }

    // ?index= : valmiin sivun JPG (ei tehdä uudelleen) – selaus "Tee kaikki sivut" -ajon jälkeen
    if (req.method === "GET" && url.pathname === "/api/page-file") {
      const file = pageFile(Number(url.searchParams.get("index")));
      const st = await fs.stat(file).catch(() => null);
      if (!st) return send(res, 404, { error: "Sivua ei ole vielä tehty" });
      return send(res, 200, {
        url: "/out/" + path.relative(outDir, file).split(path.sep).map(encodeURIComponent).join("/") + "?t=" + st.mtimeMs,
        name: path.basename(file), w: pageWpx, h: pageHpx,
      });
    }

    // Näytä aukeamat-kansio Finderissa
    if (req.method === "POST" && url.pathname === "/api/reveal-spreads") {
      if (process.platform === "darwin") execFile("open", [path.resolve(spreadDir)]);
      return send(res, 200, { ok: true });
    }

    // { index }: näytä sivun JPG Finderissa
    if (req.method === "POST" && url.pathname === "/api/reveal") {
      const { index } = await body(req);
      const file = path.resolve(pageFile(Number(index)));
      if (process.platform === "darwin") execFile("open", ["-R", file]);
      return send(res, 200, { ok: true });
    }

    // Valmiit sivut: /out/sivut-jpg/xxx.jpg (vain out-kansion JPG:t)
    if (req.method === "GET" && url.pathname.startsWith("/out/")) {
      const file = path.resolve(outDir, "." + decodeURIComponent(url.pathname.slice(4)));
      if (!file.startsWith(outDir + path.sep) || !/\.jpe?g$/i.test(file)) return send(res, 403, "Kielletty", "text/plain");
      const buf = await fs.readFile(file).catch(() => null);
      if (!buf) return send(res, 404, "Ei löydy", "text/plain");
      res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "no-store" });
      return res.end(buf);
    }

    if (req.method === "POST" && url.pathname === "/api/photo") {
      const { id, ...changes } = await body(req);
      const result = await serial(async () => {
        const book = await readBook();
        const p = book.photos.find((x) => x.id === id);
        if (!p) return null;
        for (const k of PHOTO_FIELDS) {
          if (k in changes) (p as any)[k] = k === "showMeta" ? !!changes[k] : String(changes[k]);
        }
        let reordered: Book | undefined;
        let note: string | undefined;
        if ("dateText" in changes && p.dateText.trim()) {
          const dt = parseFiDate(p.dateText, p.date ? new Date(p.date) : null);
          if (!dt) note = "Päivämäärää ei tunnistettu (muoto 24.12.2025) – kuvan paikka kirjassa ei muuttunut";
          else if (dt.toISOString() !== p.date) {
            const before = book.photos.filter((x) => !x.removed).map((x) => x.id);
            p.date = dt.toISOString();
            p.dateManual = true;
            book.pages = paginate(book.photos, book.pages);
            const after = book.photos.filter((x) => !x.removed).map((x) => x.id);
            if (before.join("|") !== after.join("|") && (p.section?.trim() || p.sectionEnd)) {
              // Väliotsikko/loppumerkki pysyy paikallaan: siirtyy kuvalle, joka oli siirretyn jälkeen
              const next = book.photos.find((x) => x.id === before[before.indexOf(id) + 1]);
              if (next && next.id !== id && !next.section?.trim() && !next.sectionEnd) {
                if (p.section?.trim()) { next.section = p.section; p.section = ""; }
                else { next.sectionEnd = true; delete p.sectionEnd; }
                book.pages = paginate(book.photos, book.pages);
              }
            }
            reordered = book;
          }
        }
        await writeBook(book);
        return { photo: p as Photo, book: reordered, note };
      });
      return result ? send(res, 200, result) : send(res, 404, { error: "Kuvaa ei löydy" });
    }

    // { id, prev, apply }: prev = kuvan paikka ennen muokkausta; apply=false → kerro montako kuvaa löytyy, apply=true → aseta niille esimerkkikuvan paikka
    if (req.method === "POST" && url.pathname === "/api/nearby") {
      const { id, prev, apply } = await body(req);
      const result = await serial(async () => {
        const book = await readBook();
        const { ex, replace, kept } = await nearby(book, id, String(prev ?? ""));
        if (apply && ex && replace.length) {
          for (const p of replace) p.place = ex.place;
          await writeBook(book);
        }
        return { place: ex?.place ?? "", ids: replace.map((p) => p.id), kept: kept.length };
      });
      return send(res, 200, result);
    }

    // { id, section } : väliotsikko alkaa tästä kuvasta (tyhjä = poista)
    // { id, sectionEnd }: loppumerkki ennen tätä kuvaa (true/false). Sivutus tehdään heti uudelleen.
    if (req.method === "POST" && url.pathname === "/api/section") {
      const data = await body(req);
      const { id } = data;
      const book = await serial(async () => {
        const book = await readBook();
        const p = book.photos.find((x) => x.id === id);
        if (!p) return null;
        // Tyhjä merkkijono (ei poistoa), jotta vanhoja sivuotsikoita ei tuoda takaisin väliotsikoiksi
        delete p.markerFrom; // käsin muutettu → ei enää palauteta automaattisesti
        if ("section" in data) {
          p.section = String(data.section ?? "").trim();
          if (p.section) delete p.sectionEnd; // väliotsikko päättää edellisen alueen jo itsessään
        }
        if ("sectionEnd" in data) {
          if (data.sectionEnd) { p.sectionEnd = true; if (p.section) p.section = ""; }
          else delete p.sectionEnd;
        }
        book.pages = paginate(book.photos, book.pages);
        await writeBook(book);
        return book;
      });
      return book ? send(res, 200, book) : send(res, 404, { error: "Kuvaa ei löydy" });
    }

    // { id, removed }: poista kuva kirjasta / palauta. Tiedostoa ei poisteta. Sivutus uudelleen.
    if (req.method === "POST" && url.pathname === "/api/remove") {
      const { id, removed } = await body(req);
      const book = await serial(async () => {
        const book = await readBook();
        const i = book.photos.findIndex((x) => x.id === id);
        const p = book.photos[i];
        if (!p) return null;
        if (removed && !p.removed) {
          // Väliotsikko tai loppumerkki siirtyy seuraavalle kirjassa olevalle kuvalle, ettei se katoa
          const next = book.photos.slice(i + 1).find((x) => !x.removed);
          if (next && !next.section?.trim() && !next.sectionEnd && (p.section?.trim() || p.sectionEnd)) {
            if (p.section?.trim()) { next.section = p.section; p.section = ""; }
            else { next.sectionEnd = true; delete p.sectionEnd; }
            next.markerFrom = p.id;
          }
          p.removed = true;
        } else if (!removed && p.removed) {
          delete p.removed;
          // Siirretty väliotsikko/loppumerkki takaisin palautetulle kuvalle
          const holder = book.photos.find((x) => x.markerFrom === id);
          if (holder) {
            if (holder.section?.trim()) { p.section = holder.section; holder.section = ""; }
            else if (holder.sectionEnd) { p.sectionEnd = true; delete holder.sectionEnd; }
            delete holder.markerFrom;
          }
        }
        book.pages = paginate(book.photos, book.pages);
        await writeBook(book);
        return book;
      });
      return book ? send(res, 200, book) : send(res, 404, { error: "Kuvaa ei löydy" });
    }

    // Kuvan lisäys: POST /api/upload?name=<tiedostonimi>, runko = tiedoston tavut sellaisenaan.
    // Tallentuu photos/-kansioon, käsitellään kuten extractissa ja lisätään kirjaan aikajärjestykseen.
    if (req.method === "POST" && url.pathname === "/api/upload") {
      const name = path.basename(url.searchParams.get("name") ?? "");
      if (!name || !IMG_EXT.includes(path.extname(name).toLowerCase()))
        return send(res, 400, { error: "Vain kuvatiedostot (JPG, HEIC, PNG)" });
      const buf = await rawBody(req);

      // Sama tiedosto jo kirjassa? (sama nimi ja sisältö) → ei lisätä toista kertaa; poistettu palautetaan
      const same = existsSync(path.join(photosDir, name)) && (await fs.readFile(path.join(photosDir, name))).equals(buf);
      if (same) {
        const r = await serial(async () => {
          const book = await readBook();
          const p = book.photos.find((x) => x.id === name);
          if (!p) return null;
          if (!p.removed) return { status: "exists", id: name };
          delete p.removed;
          book.pages = paginate(book.photos, book.pages);
          await writeBook(book);
          return { status: "restored", id: name, book };
        });
        if (r) return send(res, 200, r);
      }

      const file = same ? name : await freeName(name);
      await fs.mkdir(imgDir, { recursive: true });
      await fs.writeFile(path.join(photosDir, file), buf);
      let photo: Photo;
      try {
        await loadGeoCache();
        photo = await processPhoto(file);
        await saveGeoCache();
      } catch (e: any) {
        await fs.rm(path.join(photosDir, file), { force: true });
        return send(res, 400, { error: "Kuvaa ei voitu käsitellä: " + (e?.message ?? e) });
      }
      const book = await serial(async () => {
        const book = await readBook();
        book.photos = book.photos.filter((x) => x.id !== photo.id).concat(photo);
        book.pages = paginate(book.photos, book.pages);
        await writeBook(book);
        return book;
      });
      console.log(`Lisätty: ${file}${file !== name ? ` (alkuperäinen nimi ${name})` : ""}`);
      return send(res, 200, { status: "added", id: photo.id, book });
    }

    // Kuvat: /img/xxx.jpg → data/img/xxx.jpg (vain data-kansion sisältä)
    if (req.method === "GET" && url.pathname.startsWith("/img/")) {
      const file = path.resolve(dataDir, "." + decodeURIComponent(url.pathname));
      if (!file.startsWith(dataDir + path.sep)) return send(res, 403, "Kielletty", "text/plain");
      const buf = await fs.readFile(file).catch(() => null);
      if (!buf) return send(res, 404, "Ei löydy", "text/plain");
      res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "max-age=3600" });
      return res.end(buf);
    }

    send(res, 404, "Ei löydy", "text/plain");
  } catch (e: any) {
    console.error(e);
    send(res, 500, { error: e?.message ?? String(e) });
  }
});

process.on("SIGINT", async () => { await closeBrowser(); process.exit(0); });

server.on("error", (e: NodeJS.ErrnoException) => {
  if (e.code === "EADDRINUSE") {
    console.error(`\nEditori on jo käynnissä (portti ${PORT} varattu): avaa http://localhost:${PORT} selaimessa.`);
    console.error(`Jos haluat käynnistää sen uudelleen, lopeta vanha: mene sen Terminal-ikkunaan ja paina Ctrl+C.`);
    console.error(`Jos ikkunaa ei löydy, aja:  kill $(lsof -tiTCP:${PORT} -sTCP:LISTEN)\n`);
    process.exit(1);
  }
  throw e;
});

server.listen(PORT, "127.0.0.1", () => {
  const url = `http://localhost:${PORT}`;
  console.log(`Kuvatekstieditori: ${url}  (lopeta: Ctrl+C)`);
  if (process.platform === "darwin" && !process.env.NO_OPEN) exec(`open ${url}`);
});

const HTML = /* html */ `<!DOCTYPE html>
<html lang="fi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Kuvatekstit – valokuvakirja 2025</title>
<style>
  :root { --bg:#f6f4f0; --card:#fff; --ink:#222; --muted:#888; --line:#e2ddd5; --accent:#b5651d; }
  * { box-sizing: border-box; }
  body { margin:0; font:15px/1.4 -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif; background:var(--bg); color:var(--ink); }
  header { position:sticky; top:0; z-index:5; background:var(--bg); border-bottom:1px solid var(--line);
           padding:10px 24px; display:flex; gap:16px; align-items:center; flex-wrap:wrap; }
  header h1 { font-size:17px; margin:0; font-weight:600; }
  header .stat { color:var(--muted); font-size:13px; }
  #addBtn { font:inherit; font-size:13px; padding:5px 12px; border-radius:6px; border:1px solid var(--accent);
            background:var(--accent); color:#fff; cursor:pointer; }
  #allBtn { font:inherit; font-size:13px; padding:5px 12px; border-radius:6px; border:1px solid var(--accent);
            background:#fff; color:var(--accent); cursor:pointer; }
  #allBtn:disabled { opacity:.6; cursor:wait; }
  #addBtn:disabled { opacity:.5; cursor:wait; }
  #drop { position:fixed; inset:12px; border:3px dashed var(--accent); border-radius:16px; background:rgba(246,244,240,.92);
          display:none; align-items:center; justify-content:center; font-size:22px; color:var(--accent); z-index:20; pointer-events:none; }
  body.dragging #drop { display:flex; }
  header label { font-size:13px; color:var(--muted); display:flex; gap:6px; align-items:center; }
  #status { margin-left:auto; font-size:13px; color:var(--muted); min-width:90px; text-align:right; }
  #status.err { color:#c0392b; }
  main { max-width:1100px; margin:0 auto; padding:16px 24px 80px; }
  .section { margin:34px 0 6px; display:flex; align-items:center; gap:10px; border-bottom:2px solid var(--accent); padding-bottom:4px; }
  .section input { flex:1; font-size:20px; font-weight:600; border:none; background:transparent; padding:4px 2px; }
  .section input::placeholder { font-weight:400; color:#bbb; }
  .section .info { font-size:12px; color:var(--muted); white-space:nowrap; }
  .section .del { border:none; background:none; color:var(--muted); font-size:18px; cursor:pointer; padding:0 4px; }
  .section .del:hover { color:#c0392b; }
  .addsec { height:18px; margin:2px 0; display:flex; align-items:center; justify-content:center; }
  .addsec { gap:6px; }
  .secend { margin:14px 0 22px; display:flex; align-items:center; gap:10px; font-size:12px; color:var(--accent); }
  .secend::before, .secend::after { content:""; flex:1; border-top:2px dashed var(--accent); }
  .secend button { border:none; background:none; color:var(--muted); font-size:16px; cursor:pointer; padding:0 2px; }
  .secend button:hover { color:#c0392b; }
  .addsec button { font:inherit; font-size:12px; color:var(--muted); background:var(--bg); border:1px dashed transparent;
                   border-radius:12px; padding:1px 10px; cursor:pointer; opacity:.35; }
  .addsec:hover button, .addsec button:focus { opacity:1; border-color:var(--accent); color:var(--accent); }
  .pagebreak { font-size:11px; color:var(--muted); text-transform:uppercase; letter-spacing:.06em; margin:8px 0 4px;
               display:flex; align-items:center; gap:8px; }
  .pagebreak button { font:inherit; font-size:11px; text-transform:none; letter-spacing:0; padding:2px 9px; border-radius:10px;
                      border:1px solid var(--line); background:#fff; color:var(--muted); cursor:pointer; }
  .pagebreak button:hover { border-color:var(--accent); color:var(--accent); }
  .pagebreak button:disabled { cursor:wait; opacity:.6; }
  #pageview { position:fixed; inset:0; background:rgba(30,30,30,.92); display:none; flex-direction:column; align-items:center;
              justify-content:center; gap:12px; z-index:15; padding:20px; }
  #pageview.open { display:flex; }
  #pageview .frame { position:relative; max-width:94vw; max-height:80vh; box-shadow:0 4px 30px rgba(0,0,0,.5); }
  #pageview img { display:block; max-width:94vw; max-height:80vh; background:#fff; }
  #pageview .trim { position:absolute; border:1px dashed rgba(220,30,30,.85); pointer-events:none; }
  #pageview .bar { display:flex; gap:10px; align-items:center; color:#ddd; font-size:13px; flex-wrap:wrap; justify-content:center; }
  #pageview button { font:inherit; font-size:13px; padding:5px 12px; border-radius:6px; border:1px solid #888; background:#333; color:#eee; cursor:pointer; }
  #pageview button:hover { background:#555; }
  #pageview label { display:flex; gap:5px; align-items:center; }
  .pagebreak::after { content:""; flex:1; border-top:1px solid var(--line); }
  .entry.hidden .photo, .entry.hidden .addsec, .entry.hidden .pagebreak { display:none; }
  .photo { display:grid; grid-template-columns:260px 1fr; gap:18px; background:var(--card); border:1px solid var(--line);
           border-radius:10px; padding:12px; margin-bottom:10px; }
  .photo img { width:260px; height:200px; object-fit:contain; background:#eee; border-radius:6px; cursor:zoom-in; }
  .fields { display:grid; grid-template-columns:140px 1fr; gap:8px 10px; align-content:start; }
  .fields label { font-size:12px; color:var(--muted); align-self:center; }
  .fields input[type=text], .fields textarea { width:100%; font:inherit; padding:6px 8px; border:1px solid var(--line); border-radius:6px; }
  .fields textarea { resize:vertical; min-height:56px; }
  .fields input:focus, .fields textarea:focus, .section input:focus { outline:2px solid var(--accent); outline-offset:-1px; border-color:transparent; }
  .fields .missing { background:#fff6ec; }
  .nearby { grid-column:2; font-size:13px; }
  .nearby button { font:inherit; font-size:13px; padding:5px 10px; border-radius:6px; border:1px solid var(--accent);
                   background:#fff; color:var(--accent); cursor:pointer; }
  .nearby button:hover { background:var(--accent); color:#fff; }
  .nearby .note { color:var(--muted); margin-left:8px; }
  .meta { grid-column:1 / -1; display:flex; justify-content:space-between; font-size:12px; color:var(--muted); }
  .remove { border:none; background:none; color:var(--muted); font:inherit; font-size:12px; cursor:pointer; padding:0; }
  .remove:hover { color:#c0392b; text-decoration:underline; }
  #removed { margin-top:48px; border-top:1px solid var(--line); padding-top:12px; }
  #removed h2 { font-size:15px; font-weight:600; margin:0 0 10px; color:var(--muted); }
  #removed .grid { display:flex; flex-wrap:wrap; gap:10px; }
  #removed .item { width:150px; font-size:11px; color:var(--muted); text-align:center; }
  #removed img { width:150px; height:110px; object-fit:cover; border-radius:6px; opacity:.55; display:block; margin-bottom:4px; }
  #removed button { font:inherit; font-size:12px; margin-top:3px; padding:3px 10px; border-radius:6px; border:1px solid var(--accent);
                    background:#fff; color:var(--accent); cursor:pointer; }
  #removed button:hover { background:var(--accent); color:#fff; }
  .photo { transition: box-shadow .4s; }
  .photo.moved { box-shadow: 0 0 0 3px var(--accent); }
  .words.over { color:#c0392b; font-weight:600; }
  #zoom { position:fixed; inset:0; background:rgba(0,0,0,.85); display:none; align-items:center; justify-content:center; z-index:10; cursor:zoom-out; }
  #zoom img { max-width:95vw; max-height:95vh; }
</style>
</head>
<body>
<header>
  <h1>Kuvatekstit</h1>
  <span class="stat" id="stat"></span>
  <button type="button" id="allBtn" title="Tee kaikista sivuista ja aukeamista JPG-kuvat (out/sivut-jpg ja out/aukeamat-jpg)">Tee kaikki sivut</button>
  <button type="button" id="addBtn" title="Valitse kuvia tai vedä ne tälle sivulle">+ Lisää kuvia</button>
  <input type="file" id="addInput" multiple accept=".jpg,.jpeg,.heic,.heif,.png,image/jpeg,image/heic,image/heif,image/png" hidden>
  <label><input type="checkbox" id="onlyEmpty"> Näytä vain kuvat ilman tekstiä</label>
  <span class="stat">Väliotsikko: vie hiiri kuvien väliin → „+ väliotsikko tästä”</span>
  <span id="status"></span>
</header>
<main id="list">Ladataan…</main>
<div id="zoom"><img alt=""></div>
<div id="pageview">
  <div class="frame"><img alt=""><div class="trim"></div></div>
  <div class="bar">
    <span class="info"></span>
    <label><input type="checkbox" class="showTrim" checked> Näytä leikkuuviiva</label>
    <button type="button" class="prev">← Edellinen sivu</button>
    <button type="button" class="next">Seuraava sivu →</button>
    <button type="button" class="reveal">Näytä Finderissa</button>
    <button type="button" class="spreads" hidden>Aukeamat Finderissa</button>
    <button type="button" class="close">Sulje (Esc)</button>
  </div>
</div>
<div id="drop">Pudota kuvat tähän – ne lisätään kirjaan aikajärjestykseen</div>
<datalist id="places"></datalist>
<script>
const $ = (s, el = document) => el.querySelector(s);
const status = $("#status");
let book;

function setStatus(msg, err) { status.textContent = msg; status.className = err ? "err" : ""; }

async function post(url, data) {
  setStatus("Tallennetaan…");
  try {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    if (!r.ok) throw new Error((await r.json()).error || r.statusText);
    setStatus("Tallennettu ✓");
    return r.json();
  } catch (e) { setStatus("Virhe: " + e.message, true); }
}

const words = (s) => s.trim() ? s.trim().split(/\\s+/).length : 0;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[c]));

let knownPlaces = [];
let limits = { minPages: 24, maxPages: 80 };
// Ehdotukset: tutut osoitteet ensin, sitten kirjassa jo käytetyt paikat
function updatePlaces() {
  const used = book.photos.map((p) => p.place.trim()).filter(Boolean);
  const all = [...new Set([...knownPlaces, ...used.sort((a, b) => a.localeCompare(b, "fi"))])];
  $("#places").innerHTML = all.map((v) => '<option value="' + esc(v) + '">').join("");
}

// Kun paikannimeä muokataan, tarjotaan samaa nimeä saman paikan muille kuville
async function offerNearby(el, p, prev) {
  const box = $(".nearby", el);
  box.innerHTML = "";
  if (!p.place.trim()) return;
  const r = await (await fetch("/api/nearby", { method: "POST", body: JSON.stringify({ id: p.id, prev, apply: false }) })).json();
  const note = r.kept ? '<span class="note">(' + r.kept + ' käsin muutettua paikkaa jätetään ennalleen)</span>' : "";
  if (!r.ids.length) { box.innerHTML = r.kept ? note : ""; return; }
  box.innerHTML = '<button type="button">Käytä nimeä "' + esc(p.place) + '" myös ' + r.ids.length + ' muuhun saman paikan kuvaan</button>' + note;
  $("button", box).addEventListener("click", async () => {
    const res = await post("/api/nearby", { id: p.id, prev, apply: true });
    if (!res) return;
    for (const id of res.ids) {
      const q = book.photos.find((x) => x.id === id);
      if (q) q.place = res.place;
      const f = document.querySelector('.entry[data-id="' + CSS.escape(id) + '"] [data-k=place]');
      if (f) { f.value = res.place; f.classList.remove("missing"); }
    }
    box.innerHTML = '<span class="note">✓ Paikka "' + esc(res.place) + '" asetettu ' + res.ids.length + ' kuvaan</span>';
    updatePlaces();
  });
}

function updateStat() {
  const inBook = book.photos.filter((p) => !p.removed);
  const done = inBook.filter((p) => p.text.trim()).length;
  const n = book.pages.length;
  const warn = n > limits.maxPages ? " ⚠ liikaa sivuja (max " + limits.maxPages + ") – vähennä väliotsikoita" : "";
  $("#stat").textContent = done + " / " + inBook.length + " kuvalla teksti · " + n + " sivua" + warn;
  $("#stat").style.color = warn ? "#c0392b" : "";
}

function applyFilter() {
  const only = $("#onlyEmpty").checked;
  document.querySelectorAll(".entry").forEach((el) => {
    const p = book.photos.find((x) => x.id === el.dataset.id);
    el.classList.toggle("hidden", only && !!p.text.trim());
  });
}

// Väliotsikon tallennus: palvelin sivuttaa uudelleen ja palauttaa koko kirjan.
// Näkymä piirretään uudelleen niin, että kyseinen kuva pysyy samassa kohdassa ruutua.
async function saveSection(id, value) { return saveSectionData(id, { section: value }); }
async function saveSectionData(id, data) {
  const anchor = document.querySelector('.entry[data-id="' + CSS.escape(id) + '"]');
  const y = anchor ? anchor.getBoundingClientRect().top : 0;
  const b = await post("/api/section", { id, ...data });
  if (!b) return;
  book = b;
  render();
  const again = document.querySelector('.entry[data-id="' + CSS.escape(id) + '"]');
  if (again) window.scrollBy(0, again.getBoundingClientRect().top - y);
}

function sectionBar(p, info) {
  const bar = document.createElement("div");
  bar.className = "section";
  bar.innerHTML = '<input type="text" placeholder="Väliotsikko, esim. Juhannus" value="' + esc(p.section || "") + '">' +
    '<span class="info">' + info + '</span><button type="button" class="del" title="Poista väliotsikko">×</button>';
  const inp = $("input", bar);
  inp.addEventListener("change", () => saveSection(p.id, inp.value));
  $(".del", bar).addEventListener("click", () => saveSection(p.id, ""));
  return bar;
}

// Loppumerkki: edellinen alue päättyy ennen tätä kuvaa
function endBar(p, prevTitle) {
  const bar = document.createElement("div");
  bar.className = "secend";
  bar.innerHTML = '<span>' + (prevTitle ? "„" + esc(prevTitle) + "” päättyy · seuraavat kuvat ilman väliotsikkoa" : "Alue päättyy · uusi sivu") +
    '</span><button type="button" title="Poista loppumerkki">×</button>';
  $("button", bar).addEventListener("click", () => saveSectionData(p.id, { sectionEnd: false }));
  return bar;
}

// Kuvien väliin: "+ väliotsikko tästä" ja (väliotsikkoalueen sisällä) "⏎ alue päättyy tähän"
function addSectionButton(p, inTitle) {
  const box = document.createElement("div");
  box.className = "addsec";
  box.innerHTML = '<button type="button">+ väliotsikko tästä</button>' +
    (inTitle ? '<button type="button" class="end" title="„' + esc(inTitle) + '” päättyy ennen tätä kuvaa">⏎ alue päättyy tähän</button>' : "");
  const end = $(".end", box);
  if (end) end.addEventListener("click", () => saveSectionData(p.id, { sectionEnd: true }));
  $("button", box).addEventListener("click", () => {
    const bar = sectionBar({ id: p.id, section: "" }, "uusi");
    box.replaceWith(bar);
    const inp = $("input", bar);
    inp.focus();
    // Jos kenttä jätetään tyhjäksi, palautetaan nappi
    inp.addEventListener("blur", () => { if (!inp.value.trim() && bar.isConnected) bar.replaceWith(addSectionButton(p, inTitle)); });
  });
  return box;
}

function photoCard(p) {
  const id = p.id;
  const el = document.createElement("div");
  el.className = "photo";
  el.innerHTML =
    '<img loading="lazy" src="/' + esc(p.file) + '" alt="">' +
    '<div class="fields">' +
      '<label>Päivämäärä</label><input type="text" data-k="dateText" value="' + esc(p.dateText) + '" placeholder="esim. 14.7.2025">' +
      '<label>Paikka</label><input type="text" data-k="place" value="' + esc(p.place) + '" list="places" placeholder="Kirjoita tai valitse listasta">' +
      '<div class="nearby"></div>' +
      '<label>Teksti</label><textarea data-k="text" placeholder="Lyhyt teksti kuvaan">' + esc(p.text) + '</textarea>' +
      '<label>Näytä pvm ja paikka</label><div><input type="checkbox" data-k="showMeta"' + (p.showMeta ? " checked" : "") + '></div>' +
      '<div class="meta"><span>' + esc(p.id) + ' · <button type="button" class="remove" title="Poista kirjasta (voi palauttaa sivun lopusta)">Poista kirjasta</button></span><span class="words"></span></div>' +
    '</div>';
  const wc = $(".words", el);
  const refresh = () => {
    el.querySelectorAll("[data-k=dateText],[data-k=place]").forEach((f) => f.classList.toggle("missing", !f.value.trim()));
    const n = words($("[data-k=text]", el).value);
    wc.textContent = n ? n + " sanaa" : "";
    wc.classList.toggle("over", n > 8);
  };
  refresh();
  el.querySelectorAll("[data-k]").forEach((f) => {
    const k = f.dataset.k;
    f.addEventListener("input", refresh);
    f.addEventListener("change", async () => {
      const v = f.type === "checkbox" ? f.checked : f.value;
      const prev = p.place;
      const r = await post("/api/photo", { id, [k]: v });
      if (!r) return;
      Object.assign(p, r.photo);
      updateStat();
      if (k === "place") { updatePlaces(); offerNearby(el, p, prev); }
      if (r.note) setStatus(r.note, true);
      if (r.book) showMoved(id, r.book);
    });
  });
  $("img", el).addEventListener("click", () => { $("#zoom img").src = "/" + p.file; $("#zoom").style.display = "flex"; });
  $(".remove", el).addEventListener("click", () => setRemoved(p.id, true));
  return el;
}

// Poista kirjasta / palauta. Kun poistetaan, viereinen kuva pysyy ruudulla samassa kohdassa.
async function setRemoved(id, removed) {
  const ids = [...document.querySelectorAll(".entry")].map((e) => e.dataset.id);
  const i = ids.indexOf(id);
  const keepId = removed ? ids[i + 1] ?? ids[i - 1] : id;
  const sel = (x) => document.querySelector('.entry[data-id="' + CSS.escape(x) + '"]');
  const y = removed && sel(id) ? sel(id).getBoundingClientRect().top : null;
  const b = await post("/api/remove", { id, removed });
  if (!b) return;
  book = b;
  render();
  const again = keepId && sel(keepId);
  if (removed && again && y !== null) window.scrollBy(0, again.getBoundingClientRect().top - y);
  else if (!removed && again) again.scrollIntoView({ block: "center" });
  setStatus(removed ? "Poistettu kirjasta – palautus sivun lopusta" : "Palautettu ✓");
}

// Päivämäärän muutos järjesti kirjan uudelleen: piirretään ja näytetään kuva uudella paikallaan
function showMoved(id, b) {
  const pageOf = (bk) => bk.pages.findIndex((pg) => pg.photos.includes(id));
  const oldPage = pageOf(book);
  book = b;
  render();
  const newPage = pageOf(book);
  const el = document.querySelector('.entry[data-id="' + CSS.escape(id) + '"] .photo');
  if (!el) return;
  if (newPage !== oldPage) {
    el.scrollIntoView({ block: "center" });
    el.classList.add("moved");
    setTimeout(() => el.classList.remove("moved"), 2500);
    setStatus("Kuva siirtyi sivulle " + (newPage + 1) + " ✓");
  }
}

// ---- Sivun JPG ja esikatselu ----
let viewIndex = null;
let browseMode = false; // true: "Tee kaikki sivut" -ajon jälkeen selataan valmiita kuvia (ei tehdä uudelleen)

async function openPage(i) {
  if (!browseMode) return makePage(i);
  const r = await fetch("/api/page-file?index=" + i);
  const j = await r.json();
  if (!r.ok) { setStatus(j.error, true); return; }
  showPage(i, j);
}
async function makePage(i, btn) {
  if (btn) { btn.disabled = true; btn.textContent = "Tehdään…"; }
  setStatus("Tehdään sivua " + (i + 1) + "…");
  try {
    const r = await fetch("/api/render-page", { method: "POST", body: JSON.stringify({ index: i }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || r.statusText);
    showPage(i, j);
    setStatus("Sivu " + (i + 1) + " valmis: out/sivut-jpg/" + j.name + " ✓");
  } catch (e) { setStatus("Sivun teko epäonnistui: " + e.message, true); }
  finally { if (btn) { btn.disabled = false; btn.textContent = "Tee sivu"; } }
}

function showPage(i, j) {
  viewIndex = i;
  const v = $("#pageview"), img = $("img", v);
  img.onload = () => {
    // Leikkuuviiva: leikkuuvara joka reunassa (esim. 3 mm / 300 mm)
    const pg = limits.page, t = $(".trim", v);
    const fx = pg.bleed / pg.w, fy = pg.bleed / pg.h;
    Object.assign(t.style, { left: fx * 100 + "%", right: fx * 100 + "%", top: fy * 100 + "%", bottom: fy * 100 + "%" });
  };
  img.src = j.url;
  $(".info", v).textContent = "Sivu " + (i + 1) + " / " + pageCount() + " · " + j.name + " · " + j.w + " × " + j.h + " px";
  $(".prev", v).disabled = i <= 0;
  $(".next", v).disabled = i >= pageCount() - 1;
  v.classList.add("open");
}
const closePage = () => { $("#pageview").classList.remove("open"); viewIndex = null; browseMode = false; $("#pageview .spreads").hidden = true; };
$("#pageview .close").addEventListener("click", closePage);
$("#pageview .prev").addEventListener("click", () => viewIndex > 0 && openPage(viewIndex - 1));
$("#pageview .next").addEventListener("click", () => viewIndex < pageCount() - 1 && openPage(viewIndex + 1));
$("#pageview .spreads").addEventListener("click", () => fetch("/api/reveal-spreads", { method: "POST" }));
// Nuolinäppäimet selaavat sivuja esikatselussa
document.addEventListener("keydown", (e) => {
  if (viewIndex === null) return;
  if (e.key === "ArrowLeft") $("#pageview .prev").click();
  if (e.key === "ArrowRight") $("#pageview .next").click();
});
// Selaustilassa mukana myös lopun tyhjät täytesivut (kirjan sivumäärä parilliseksi / minimiin)
const pageCount = () => (browseMode ? allPages : book.pages.length);
let allPages = 0;

// ---- Kaikki sivut kerralla ----
$("#allBtn").addEventListener("click", async () => {
  const btn = $("#allBtn");
  const r = await fetch("/api/render-all", { method: "POST" });
  if (!r.ok) { setStatus((await r.json()).error, true); return; }
  btn.disabled = true;
  setStatus("Tehdään sivuja…");
  const poll = async () => {
    const j = await (await fetch("/api/render-all")).json();
    if (j.running) {
      btn.textContent = j.total ? "Tehdään " + j.done + " / " + j.total + "…" : "Valmistellaan…";
      setStatus(j.total ? "Tehdään sivuja " + j.done + " / " + j.total + "…" : "Valmistellaan sivuja…");
      return setTimeout(poll, 700);
    }
    btn.disabled = false; btn.textContent = "Tee kaikki sivut";
    if (j.error) return setStatus("Sivujen teko epäonnistui: " + j.error, true);
    const res = j.result;
    allPages = res.pages;
    setStatus("Valmis: " + res.pages + " sivua" + (res.blanks ? " (" + res.blanks + " tyhjää lopussa)" : "") + " ja " + res.spreads + " aukeamaa, " + Math.round(res.seconds) + " s ✓");
    browseMode = true;
    $("#pageview .spreads").hidden = false;
    openPage(0);
  };
  poll();
});
$("#pageview .reveal").addEventListener("click", () => fetch("/api/reveal", { method: "POST", body: JSON.stringify({ index: viewIndex }) }));
$("#pageview .showTrim").addEventListener("change", (e) => ($("#pageview .trim").style.display = e.target.checked ? "" : "none"));
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePage(); });

function removedList() {
  const gone = book.photos.filter((p) => p.removed);
  const box = document.createElement("section");
  box.id = "removed";
  if (!gone.length) return box;
  box.innerHTML = '<h2>Poistetut kuvat (' + gone.length + ') – eivät tule kirjaan</h2><div class="grid"></div>';
  for (const p of gone) {
    const it = document.createElement("div");
    it.className = "item";
    it.innerHTML = '<img loading="lazy" src="/' + esc(p.file) + '" alt=""><div>' + esc(p.dateText || p.id) + '</div><button type="button">Palauta</button>';
    $("button", it).addEventListener("click", () => setRemoved(p.id, false));
    $("img", it).addEventListener("click", () => { $("#zoom img").src = "/" + p.file; $("#zoom").style.display = "flex"; });
    box.querySelector(".grid").append(it);
  }
  return box;
}

function render() {
  const byId = new Map(book.photos.map((p) => [p.id, p]));
  const list = $("#list");
  list.innerHTML = "";

  // Väliotsikoiden koko: montako kuvaa ja sivua kunkin alla
  const secInfo = new Map();
  let cur = null;
  book.pages.forEach((pg) => {
    const first = byId.get(pg.photos[0]);
    if (first && (first.section || "").trim()) { cur = { photos: 0, pages: 0 }; secInfo.set(first.id, cur); }
    else if (first && first.sectionEnd) cur = null;
    if (cur) { cur.photos += pg.photos.length; cur.pages++; }
  });

  let curTitle = null; // väliotsikko, jonka alueella ollaan
  book.pages.forEach((page, i) => {
    page.photos.forEach((id, j) => {
      const p = byId.get(id);
      if (!p) return;
      const entry = document.createElement("div");
      entry.className = "entry";
      entry.dataset.id = id;
      const info = secInfo.get(id);
      if ((p.section || "").trim() && info) {
        entry.append(sectionBar(p, info.photos + " kuvaa · " + info.pages + (info.pages === 1 ? " sivu" : " sivua")));
        curTitle = p.section.trim();
      } else if (p.sectionEnd) {
        entry.append(endBar(p, curTitle));
        curTitle = null;
      } else {
        entry.append(addSectionButton(p, curTitle));
      }
      if (j === 0) {
        const br = document.createElement("div");
        br.className = "pagebreak";
        br.innerHTML = "<span>Sivu " + (i + 1) + " · " + page.photos.length + (page.photos.length === 1 ? " kuva" : " kuvaa") +
          '</span><button type="button" title="Tee sivusta JPG-kuva (out/sivut-jpg) ja näytä se">Tee sivu</button>';
        $("button", br).addEventListener("click", (e) => makePage(i, e.target));
        entry.append(br);
      }
      entry.append(photoCard(p));
      list.append(entry);
    });
  });
  list.append(removedList());
  updateStat();
  updatePlaces();
  applyFilter();
}

$("#zoom").addEventListener("click", () => ($("#zoom").style.display = "none"));
document.addEventListener("keydown", (e) => { if (e.key === "Escape") $("#zoom").style.display = "none"; });
$("#onlyEmpty").addEventListener("change", applyFilter);

// ---- Kuvien lisäys: nappi tai vedä ja pudota ----
const IMG_RE = /\.(jpe?g|heic|heif|png)$/i;
async function uploadFiles(fileList) {
  const files = [...fileList];
  const list = files.filter((f) => IMG_RE.test(f.name));
  const notImg = files.length - list.length;
  if (!list.length) { setStatus("Ei kuvatiedostoja (JPG, HEIC, PNG)", true); return; }
  $("#addBtn").disabled = true;
  const added = [], failed = [];
  let exists = 0, restored = 0;
  for (const [i, f] of list.entries()) {
    setStatus("Lisätään kuvia " + (i + 1) + " / " + list.length + "…");
    try {
      const r = await fetch("/api/upload?name=" + encodeURIComponent(f.name), { method: "POST", body: f });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || r.statusText);
      if (j.book) book = j.book;
      if (j.status === "exists") exists++;
      else { added.push(j.id); if (j.status === "restored") restored++; }
    } catch (e) { failed.push(f.name + " (" + e.message + ")"); }
  }
  $("#addBtn").disabled = false;
  render();
  // Näytetään ensimmäinen lisätty kuva ja korostetaan kaikki lisätyt hetken
  const els = added.map((id) => document.querySelector('.entry[data-id="' + CSS.escape(id) + '"] .photo')).filter(Boolean);
  els.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
  if (els[0]) els[0].scrollIntoView({ block: "center" });
  els.forEach((el) => { el.classList.add("moved"); setTimeout(() => el.classList.remove("moved"), 4000); });
  const parts = [];
  if (added.length - restored) parts.push((added.length - restored) + " lisätty");
  if (restored) parts.push(restored + " palautettu poistetuista");
  if (exists) parts.push(exists + " oli jo kirjassa");
  if (notImg) parts.push(notImg + " ei ollut kuva");
  if (failed.length) parts.push("epäonnistui: " + failed.join(", "));
  setStatus(parts.join(" · ") || "Ei muutoksia", failed.length > 0);
}
$("#addBtn").addEventListener("click", () => $("#addInput").click());
$("#addInput").addEventListener("change", (e) => { uploadFiles(e.target.files); e.target.value = ""; });
let dragDepth = 0;
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes("Files");
window.addEventListener("dragenter", (e) => { if (hasFiles(e)) { dragDepth++; document.body.classList.add("dragging"); } });
window.addEventListener("dragleave", () => { if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove("dragging"); } });
window.addEventListener("dragover", (e) => { if (hasFiles(e)) e.preventDefault(); });
window.addEventListener("drop", (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault(); dragDepth = 0; document.body.classList.remove("dragging");
  uploadFiles(e.dataTransfer.files);
});
// Tallenna myös, jos sivu suljetaan kesken kirjoituksen
window.addEventListener("beforeunload", () => document.activeElement?.blur());

Promise.all(["/api/book", "/api/places", "/api/limits"].map((u) => fetch(u).then((r) => r.json())))
  .then(([b, places, lim]) => { book = b; knownPlaces = places; limits = lim; render(); })
  .catch((e) => setStatus("Lataus epäonnistui: " + e.message, true));
</script>
</body>
</html>`;
