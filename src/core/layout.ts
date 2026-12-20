// Sivujen taitto HTML:ksi ilman Node-riippuvuuksia. Mac-versiossa kääre src/layout.ts
// (käyttävät render.ts ja pagejpg.ts); selainversio kutsuu suoraan.
// Ulkoasu (tausta, fontit, värit, kehykset) tulee tyylistä: src/core/themes.ts, valinta spec.theme.
import type { Photo, Page } from "./types.js";
import { pageSize, type BookSpec } from "./spec.js";
import { THEMES, type Theme } from "./themes.js";
import { fontFaceCss, type FontUrl } from "./fonts.js";

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const themeOf = (name?: string): Theme => (name && THEMES[name]) || THEMES.klassinen;

// Taiton konteksti: mitat ja asetukset, tyyli, kuvan osoite (Mac: tiedostopolku, selain: blob-URL)
// ja fonttitiedostojen osoitteet (src/core/fonts.ts)
export type LayoutCtx = { spec: BookSpec; theme: Theme; src: (p: Photo) => string; fontUrl: FontUrl };

const PT = 25.4 / 72; // 1 pt millimetreinä
const LINE = 1.3; // kuvatekstien line-height
const CAP_PAD = 1.6, TXT_GAP = 0.6; // mm: kuvatekstin yläväli, oman tekstin väli pvm-riviin
const ICON_CHARS = 8; // ikonit ja väli pvm:n ja paikan välissä merkkeinä (rivitysarvio)
const META_EM = 0.6; // pvm/paikka-rivin merkin keskileveys (harvennus mukana)
const TITLE_GAP = 4; // otsikon ja kuvien väli

const titleH = (t: Theme) => t.titleSize * PT * 1.25 + (t.titleRule ? 2.6 : 0) + TITLE_GAP;

// ---- Kuvateksti: päivämäärä (kalenteri) vasemmalla, paikka (sijainti) oikealla, oma teksti alla ----
const ICON_CAL = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>`;
const ICON_PIN = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.5s-7-6.3-7-12a7 7 0 0 1 14 0c0 5.7-7 12-7 12z"/><circle cx="12" cy="9.5" r="2.6"/></svg>`;

const dateOf = (p: Photo) => (p.showMeta ? p.dateText?.trim() ?? "" : "");
const placeOf = (p: Photo) => (p.showMeta ? p.place?.trim() ?? "" : "");
const textOf = (p: Photo) => p.text?.trim() ?? "";

function caption(p: Photo): string {
  const date = dateOf(p), place = placeOf(p), t = textOf(p);
  if (!date && !place && !t) return "";
  const meta = date || place
    ? `<span class="meta">${date ? `<span class="d">${ICON_CAL}${esc(date)}</span>` : "<span></span>"}${
        place ? `<span class="pl">${ICON_PIN}<span>${esc(place)}</span></span>` : ""}</span>`
    : "";
  return `<figcaption>${meta}${t ? `<span class="txt">${esc(t)}</span>` : ""}</figcaption>`;
}

// Rivimäärän arvio: rivitys sana kerrallaan (pitkät suomenkieliset sanat siirtyvät kokonaan
// seuraavalle riville), merkin leveys = keskileveys em × fonttikoko.
function lines(text: string, pt: number, em: number, widthMm: number): number {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return 0;
  const ch = pt * PT * em, w = Math.max(widthMm, 1);
  let n = 1, x = 0;
  for (const word of words) {
    const ww = word.length * ch;
    if (x > 0 && x + ch + ww > w) { n++; x = 0; }
    if (x === 0 && ww > w) { n += Math.ceil(ww / w) - 1; x = ww % w; } // sana pidempi kuin rivi
    else x += (x > 0 ? ch : 0) + ww;
  }
  return n;
}

// Kuvatekstin korkeus (mm) annetulla leveydellä
function capH(p: Photo, w: number, t: Theme): number {
  const date = dateOf(p), place = placeOf(p), text = textOf(p);
  if (!date && !place && !text) return 0;
  // pvm ja paikka samalla rivillä, jos mahtuvat (ikonit ja väli ≈ ICON_CHARS merkkiä); muuten
  // paikka siirtyy omalle rivilleen pvm:n alle ja rivittyy siellä (ikoni ≈ 3 merkkiä)
  const meta = date || place;
  const icon = "x".repeat(ICON_CHARS / 2 - 1);
  const oneLine = lines(`${date}${icon}${icon}${place}`.replace(/\s+/g, ""), t.metaSize, META_EM, w) === 1;
  const metaLines = !meta ? 0 : oneLine || !date || !place ? Math.max(1, lines(`${icon} ${date} ${place}`, t.metaSize, META_EM, w)) : 1 + lines(`${icon} ${place}`, t.metaSize, META_EM, w);
  const metaH = metaLines * t.metaSize * PT * LINE;
  const textH = text ? (meta ? TXT_GAP : 0) + lines(text, t.textSize, t.textCharEm, w) * t.textSize * PT * LINE : 0;
  return CAP_PAD + metaH + textH;
}

// ---- Taitto ilman rajausta (rivit) ----
// Kuvat (järjestyksessä) jaetaan riveihin; rivin korkeus valitaan niin, että kuvat täyttävät
// leveyden omassa kuvasuhteessaan. Kaikki rivijaot kokeillaan (6 kuvaa → 32 vaihtoehtoa) ja
// valitaan se, jossa kuvat ovat yhteensä suurimmat ja kaikki mahtuu kuvateksteineen sivulle.
// Kehys (pad) lisätään kuvan ympärille; kuvateksti on kehyksen sisällä kuvan alla.
type Box = { p: Photo; x: number; y: number; w: number; h: number; cap: number }; // w,h = kuvan koko

function partitions(n: number): number[][] {
  const out: number[][] = [];
  for (let mask = 0; mask < 1 << (n - 1); mask++) {
    const sizes: number[] = [];
    let cur = 1;
    for (let i = 0; i < n - 1; i++) {
      if (mask & (1 << i)) { sizes.push(cur); cur = 1; } else cur++;
    }
    sizes.push(cur);
    out.push(sizes);
  }
  return out;
}

const ratioOf = (p: Photo) => p.ratio ?? (p.orientation === "portrait" ? 0.75 : p.orientation === "square" ? 1 : 4 / 3);

// Rivitaitto: kuvat riveihin (rivi täyttää leveyden), palauttaa sijoittelun ja korkeuden ylityksen
function rowsLayout(rows: Photo[][], areaW: number, areaH: number, gap: number, t: Theme) {
  const { pad, padBottom } = t.frame;
  // Kuvan korkeus, kun rivi (kuvat + kehykset + välit) täyttää koko leveyden
  const natural = rows.map((r) => (areaW - gap * (r.length - 1) - 2 * pad * r.length) / r.reduce((a, p) => a + ratioOf(p), 0));
  // Skaalaus s ≤ 1, jotta kaikki mahtuu korkeuteen. Kuvatekstin korkeus riippuu leveydestä
  // (rivitys), joten haetaan s muutamalla kierroksella.
  let s = 1;
  let caps: number[] = [];
  for (let k = 0; k < 6; k++) {
    caps = rows.map((r, ri) => Math.max(...r.map((p) => capH(p, natural[ri] * s * ratioOf(p), t))));
    const fixed = caps.reduce((a, b) => a + b, 0) + rows.length * (pad + padBottom) + gap * (rows.length - 1);
    s = Math.min(1, Math.max(0.01, (areaH - fixed) / natural.reduce((a, b) => a + b, 0)));
  }
  const rowH = rows.map((_, ri) => pad + natural[ri] * s + caps[ri] + padBottom);
  const totalH = rowH.reduce((a, b) => a + b, 0) + gap * (rows.length - 1);

  // Rivit keskitetään vaakasuunnassa, koko ryhmä pystysuunnassa
  const boxes: Box[] = [];
  let y = Math.max(0, (areaH - totalH) / 2);
  rows.forEach((r, ri) => {
    const h = natural[ri] * s;
    const rowW = r.reduce((a, p) => a + h * ratioOf(p) + 2 * pad, 0) + gap * (r.length - 1);
    let x = (areaW - rowW) / 2;
    for (const p of r) {
      const w = h * ratioOf(p);
      boxes.push({ p, x, y, w, h, cap: caps[ri] });
      x += w + 2 * pad + gap;
    }
    y += rowH[ri] + gap;
  });
  return { boxes, over: totalH - areaH };
}

// Saraketaitto: kuvat päällekkäin sarakkeisiin (sarake täyttää korkeuden), sarakkeet vierekkäin.
// Sarakkeen kuvat ovat yhtä leveitä. Hyvä, kun pystykuvien vieressä on pinottuja vaakakuvia.
function colsLayout(cols: Photo[][], areaW: number, areaH: number, gap: number, t: Theme) {
  const { pad, padBottom } = t.frame;
  const inv = cols.map((c) => c.reduce((a, p) => a + 1 / ratioOf(p), 0)); // Σ korkeus/leveys
  // Sarakkeen kuvaleveys w niin, että sarake täyttää korkeuden: Σ(w/r + cap) + kehykset + välit = areaH
  let widths = cols.map((c, ci) => (areaH - c.length * (pad + padBottom) - gap * (c.length - 1)) / inv[ci]);
  let s = 1;
  for (let k = 0; k < 6; k++) {
    widths = cols.map((c, ci) => {
      const capsSum = c.reduce((a, p) => a + capH(p, widths[ci] * s, t), 0);
      return Math.max(1, (areaH - c.length * (pad + padBottom) - gap * (c.length - 1) - capsSum) / inv[ci]);
    });
    const fixedW = cols.length * 2 * pad + gap * (cols.length - 1);
    s = Math.min(1, Math.max(0.01, (areaW - fixedW) / widths.reduce((a, b) => a + b, 0)));
  }
  const colW = widths.map((w) => w * s);
  const totalW = colW.reduce((a, w) => a + w + 2 * pad, 0) + gap * (cols.length - 1);
  const boxes: Box[] = [];
  let over = 0;
  let x = (areaW - totalW) / 2;
  cols.forEach((c, ci) => {
    const w = colW[ci];
    const items = c.map((p) => ({ p, h: w / ratioOf(p), cap: capH(p, w, t) }));
    const colH = items.reduce((a, it) => a + pad + it.h + it.cap + padBottom, 0) + gap * (c.length - 1);
    over = Math.max(over, colH - areaH);
    let y = Math.max(0, (areaH - colH) / 2); // sarake keskitetään pystysuunnassa
    for (const it of items) {
      boxes.push({ p: it.p, x, y, w, h: it.h, cap: it.cap });
      y += pad + it.h + it.cap + padBottom + gap;
    }
    x += w + 2 * pad + gap;
  });
  return { boxes, over };
}

// balance (tasapaino): 0 = vain kuvien yhteispinta-ala ratkaisee (yksi iso + pikkukuvat), 1 = vahvasti tasakokoiset
export function justify(photos: Photo[], areaW: number, areaH: number, gap: number, t: Theme, balance = 0.7): Box[] {
  let best: { boxes: Box[]; score: number } | null = null;
  let leastBad: { boxes: Box[]; over: number } | null = null; // jos mikään ei mahdu: pienin ylitys

  for (const sizes of partitions(photos.length)) {
    const groups: Photo[][] = [];
    let i = 0;
    for (const s of sizes) { groups.push(photos.slice(i, i + s)); i += s; }
    // Sama ryhmittely kokeillaan sekä riveinä että sarakkeina (1 ryhmä sarakkeena = kaikki päällekkäin)
    for (const cand of [rowsLayout(groups, areaW, areaH, gap, t), colsLayout(groups, areaW, areaH, gap, t)]) {
      if (cand.over > 0.5) {
        if (!leastBad || cand.over < leastBad.over) leastBad = cand;
        continue;
      }
      // Pisteet: kuvien yhteispinta-ala, sakko hyvin eri kokoisille kuville (BALANCE)
      const areas = cand.boxes.map((b) => b.w * b.h);
      const score = areas.reduce((a, b) => a + b, 0) * (1 - balance + balance * Math.sqrt(Math.min(...areas) / Math.max(...areas)));
      if (!best || score > best.score) best = { boxes: cand.boxes, score };
    }
  }
  if (!best && leastBad) console.warn(`  HUOM: kuvatekstit eivät mahdu sivulle (${leastBad.over.toFixed(0)} mm liikaa) – lyhennä tekstejä`);
  return best?.boxes ?? leastBad!.boxes;
}

const mm = (n: number) => n.toFixed(2) + "mm";

function figureAbs(b: Box, i: number, ctx: LayoutCtx): string {
  const { pad, padBottom, tilt } = ctx.theme.frame;
  const rot = tilt ? `transform:rotate(${(i % 2 ? 1 : -1) * tilt * (i % 3 === 2 ? 0.6 : 1)}deg);` : "";
  return `<figure class="abs" style="left:${mm(b.x)};top:${mm(b.y)};width:${mm(b.w + 2 * pad)};padding:${mm(pad)} ${mm(pad)} ${mm(padBottom)};${rot}">
    <img src="${esc(ctx.src(b.p))}" style="width:${mm(b.w)};height:${mm(b.h)}" alt="">
    ${caption(b.p)}
  </figure>`;
}

// ---- Vanha ruudukko (cropPhotos: true tai sivun layout ≠ auto): kuvat rajataan ruutuihin ----
function pickLayout(pg: Page, photos: Photo[]): string {
  if (pg.layout !== "auto") return pg.layout;
  const n = photos.length;
  if (n <= 1) return "1";
  if (n === 2) return "2";
  if (n === 3) return photos.some((p) => p.orientation === "landscape") ? "3L" : "3";
  if (n === 4) return "4";
  if (n === 5) return "5";
  return "6";
}

function figureGrid(p: Photo, ctx: LayoutCtx): string {
  return `<figure class="cell">
    <div class="ph"><img src="${esc(ctx.src(p))}" style="object-fit:${p.fit};object-position:${esc(p.focus)}" alt=""></div>
    ${caption(p)}
  </figure>`;
}

// ---- Sivu ----
export function pageHtml(pg: Page | null, index: number, byId: Map<string, Photo>, ctx: LayoutCtx): string {
  const C = ctx.spec, t = ctx.theme;
  const num = index + 1;
  const right = num % 2 === 1; // kirja alkaa oikealta sivulta -> parittomat ovat oikeita
  const left = C.bleed + (right ? C.marginInner : C.marginOuter);
  const rightM = C.bleed + (right ? C.marginOuter : C.marginInner);
  const top = C.bleed + C.marginTop;
  const bottom = C.bleed + C.marginBottom;

  if (!pg) return `<section class="page blank"></section>`;

  const photos = pg.photos.map((id) => byId.get(id)).filter((p): p is Photo => !!p);
  const title = pg.title ? `<h2>${esc(pg.title)}</h2>` : "";
  const numHtml = `<div class="num" style="${right ? `right:${rightM}mm` : `left:${left}mm`};bottom:${C.bleed + 4}mm">${num}</div>`;

  let body: string;
  if (!C.cropPhotos && pg.layout === "auto" && photos.length) {
    const areaW = C.pageW - C.marginInner - C.marginOuter;
    const areaH = C.pageH - C.marginTop - C.marginBottom - (title ? titleH(t) : 0);
    body = `<div class="free">${justify(photos, areaW, areaH, C.gap, t, C.balance).map((b, i) => figureAbs(b, i, ctx)).join("")}</div>`;
  } else {
    body = `<div class="grid l${pickLayout(pg, photos)}">${photos.map((p) => figureGrid(p, ctx)).join("")}</div>`;
  }
  return `<section class="page">
    <div class="content" style="left:${left}mm;right:${rightM}mm;top:${top}mm;bottom:${bottom}mm">${title}${body}</div>
    ${numHtml}
  </section>`;
}

export function themeCss(t: Theme, spec: BookSpec, fontUrl?: FontUrl): string {
  const f = t.frame;
  const { W, H } = pageSize(spec);
  return `${fontUrl ? fontFaceCss(fontUrl) : ""}
@page { size: ${W}mm ${H}mm; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { background: #888; }
body { font-family: ${t.metaFont}; color: ${t.textColor}; -webkit-font-smoothing: antialiased; }
.page { position: relative; width: ${W}mm; height: ${H}mm; background: ${t.pageBg}; overflow: hidden;
        page-break-after: always; break-after: page; margin: 0 auto 8mm; }
.content { position: absolute; display: flex; flex-direction: column; gap: ${TITLE_GAP}mm; }
h2 { font-family: ${t.titleFont}; font-size: ${t.titleSize}pt; font-weight: ${t.titleWeight}; font-style: ${t.titleStyle};
     text-transform: ${t.titleCase}; letter-spacing: ${t.titleTracking}em; text-align: ${t.titleAlign}; color: ${t.titleColor};
     line-height: 1.25; }
${t.titleRule ? `h2::after { content: ""; display: block; width: 14mm; height: 0.35mm; background: ${t.titleRule}; margin-top: 2.2mm;
     ${t.titleAlign === "center" ? "margin-left: auto; margin-right: auto;" : ""} }` : ""}
.free { position: relative; flex: 1; min-height: 0; }
figure.abs { position: absolute; display: block; background: ${f.bg}; box-shadow: ${f.shadow}; border-radius: ${f.radius}mm; }
figure img { display: block; border-radius: ${t.imgRadius}mm; }
figcaption { padding-top: ${CAP_PAD}mm; line-height: ${LINE}; }
.meta { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0 3mm;
        font-family: ${t.metaFont}; font-size: ${t.metaSize}pt; color: ${t.metaColor}; letter-spacing: ${t.metaTracking}em; }
.meta .d, .meta .pl { display: inline-flex; align-items: center; gap: 1.2mm; min-width: 0; }
.meta .d { white-space: nowrap; }
.meta .pl { margin-left: auto; text-align: right; }
.meta svg { width: 1.2em; height: 1.2em; flex: none; fill: none; stroke: ${t.iconColor}; stroke-width: 1.7;
            stroke-linecap: round; stroke-linejoin: round; }
.txt { display: block; font-family: ${t.textFont}; font-size: ${t.textSize}pt; font-style: ${t.textStyle}; color: ${t.textColor};
       margin-top: ${TXT_GAP}mm; }
.num { position: absolute; font-family: ${t.numFont}; font-size: 8pt; color: ${t.numColor}; letter-spacing: .05em; }
/* vanha ruudukko */
.grid { flex: 1; min-height: 0; display: grid; gap: ${spec.gap}mm; }
.l1 { grid-template: 1fr / 1fr; } .l2 { grid-template: 1fr / 1fr 1fr; } .l3 { grid-template: 1fr / 1fr 1fr 1fr; }
.l3L { grid-template: 1fr 1fr / 1.6fr 1fr; } .l3L figure:first-child { grid-row: 1 / 3; }
.l4 { grid-template: 1fr 1fr / 1fr 1fr; } .l6 { grid-template: 1fr 1fr / 1fr 1fr 1fr; }
.l5 { grid-template: 1fr 1fr / repeat(6, 1fr); } .l5 figure:nth-child(-n+2) { grid-column: span 3; } .l5 figure:nth-child(n+3) { grid-column: span 2; }
figure.cell { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.ph { flex: 1; min-height: 0; } .ph img { width: 100%; height: 100%; }
@media print { html, body { background: ${t.pageBg}; } .page { margin: 0; } }
`;
}

// Kokonainen HTML-dokumentti sivuista. firstIndex = ensimmäisen sivun indeksi kirjassa
// (sivunumero ja vasen/oikea sivu riippuvat siitä).
export function documentHtml(pages: (Page | null)[], byId: Map<string, Photo>, title: string, ctx: LayoutCtx, firstIndex = 0): string {
  return `<!DOCTYPE html><html lang="fi"><head><meta charset="utf-8">
<title>${esc(title)}</title><style>${themeCss(ctx.theme, ctx.spec, ctx.fontUrl)}</style></head>
<body>${pages.map((pg, i) => pageHtml(pg, firstIndex + i, byId, ctx)).join("\n")}</body></html>`;
}
