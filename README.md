# Valokuvakirja – Kuvatkirjaksi.fi, Select A4 vaaka kovakantinen

Automaatiota valokuvakirjojen tekemiseen.

Tekee kuvista painovalmiit `out/sivut.pdf` ja `out/kansi.pdf`.

## Asennus (Windows, kerran)

```powershell
cd valokuvakirja
npm install
npx playwright install chromium
```

CMYK-muunnos on valinnainen, ks. kohta 5.

## Käyttö

### 1. Kuvat kansioon

Kopioi kuvat kansioon `photos/` (JPG tai HEIC). Tiedostoihin pitää jäädä EXIF-tiedot:

- **iCloud for Windows / iCloud.com:** lataa muokkaamattomat alkuperäiset.
- **Jako iPhonesta:** laita jakonäkymän *Valinnat*-kohdasta *Sijainti* päälle.

### 2. Metatiedot

```powershell
npm run extract
```

Tämä tekee tiedoston `data/book.json`, jossa jokaiselle kuvalle on päivämäärä, paikka ja tyhjä tekstikenttä. Kuvat asetellaan aikajärjestyksessä 3 kuvaa sivulle. Ajon voi toistaa: muokatut tekstit ja sivujako säilyvät.

Muuta `src/config.ts`:ssä ainakin `geocodeUserAgent` (oma sähköpostiosoite) ja `title`.

### 3. Tekstien ja sivujen muokkaus (`data/book.json`)

Kuvat (`photos`):

| Kenttä | Selitys |
|---|---|
| `text` | Oma teksti |
| `dateText`, `place` | Valmiiksi täytetyt, korjattavissa |
| `showMeta` | `false` piilottaa päivämäärän ja paikan |
| `fit` | `"cover"` rajaa ruudun täyteen, `"contain"` näyttää koko kuvan |
| `focus` | Rajauksen keskipiste, esim. `"50% 25%"` = pää ei leikkaudu |

Sivut (`pages`):

| Kenttä | Selitys |
|---|---|
| `photos` | Sivun kuvat (id:t). Siirrä id:itä sivulta toiselle. |
| `layout` | `auto`, `1`, `2`, `3` (3 rinnakkain), `3L` (iso vasen + 2 oikealla), `4` |
| `title` | Valinnainen otsikko, esim. `"Juhannus"` |

### 4. Esikatselu ja PDF

```powershell
npm run render   # out/sivut.html + out/sivut.pdf
npm run cover    # out/kansi.html + out/kansi.pdf
```

Avaa `out/sivut.html` selaimessa. Muokkaa `book.json`-tiedostoa, aja `npm run render` uudelleen ja päivitä selainikkuna.

### 4b. Sivut ja aukeamat kuvina Kuvatkirjaksi-editoriin (suositeltu)

```powershell
npm run images
```

| Kansio | Sisältö | Koko |
|---|---|---|
| `out/sivut-jpg/` | `sivu-001.jpg` … | 3543 × 2551 px = 300 × 216 mm @ 300 dpi |
| `out/aukeamat-jpg/` | `aukeama-02-03.jpg` … | 7016 × 2551 px = 594 × 216 mm @ 300 dpi |

Editorissa:

1. Tee Select A4 vaaka -kirja ja lisää sivuja tarvittava määrä.
2. Tuo kuvat ja aseta ne koko sivun tai aukeaman taustakuviksi. Kuvan pitää täyttää myös leikkuuvara-alue.
3. Ensimmäinen ja viimeinen sivu ovat yksittäisiä sivuja, joten käytä niille kansion `sivut-jpg` kuvia.

Kuvissa on 3 mm leikkuuvara reunoilla, ja kuvat sekä tekstit ovat marginaalien sisällä. Pieni rajaus reunoista ei siksi haittaa.

Kun ajat komennon uudelleen, edellinen versio korvautuu.

### 5. CMYK (Kuvatkirjaksi.fi:n ohje: PDF/X-1a, ISO Coated v2)

1. Asenna Ghostscript (`gswin64c`).
2. Lataa ECI:n profiili `ISOcoated_v2_eci.icc` kansioon `icc/`.
3. Kun molemmat löytyvät, render ja cover muuntavat PDF:t automaattisesti CMYK:ksi. Muuten syntyy RGB-PDF.

Kysy asiakaspalvelulta, kelpaako RGB-PDF (sRGB) vai pitääkö tiedosto toimittaa CMYK:nä.

### 6. Lähetys

Kuvatkirjaksi.fi:n "Oma PDF" -ohjeen mukaan:

1. Kokoa samaan kansioon `kansi.pdf`, `sivut.pdf` ja tekstitiedosto, jossa on yhteys-, toimitus- ja laskutustiedot, tuote (Select A4 vaaka), kappalemäärä ja kuvien väriprofiili (sRGB).
2. Zippaa kansio.
3. Lähetä zip sähköpostilla tai WeTransferilla osoitteeseen info@kuvatkirjaksi.fi.

## Mitat (config.ts)

- **Sivu:** 294 × 210 mm + 3 mm leikkuuvara → PDF-sivu 300 × 216 mm. Sivuja 24–80; puuttuvat täytetään tyhjillä sivuilla.
- **Kansi:** 22 + 308 + 9 + 308 + 22 = 669 × 264 mm + leikkuuvara.
- **Varmista asiakaspalvelusta:**
  - Taitevara on 20 vai 22 mm (ohjeessa on molemmat).
  - Kannen leikkuuvara on 3 vai 5 mm.
  - Tuleeko sisäsivuille leikkuuvara myös sidontareunaan.

## Kuvatekstit tekoälyllä (Claude Code)

Avaa kansio VS Codessa ja pyydä Claude Codelta esimerkiksi:

> Käy läpi data/book.json ja katso kuvat kansiosta data/img. Kirjoita jokaiselle kuvalle, jonka text-kenttä on tyhjä, lyhyt lämmin suomenkielinen kuvateksti (max 8 sanaa). Ryhmittele peräkkäiset saman tapahtuman kuvat ja lisää tapahtuman ensimmäiselle sivulle title. Älä muuta muita kenttiä.

## Selainversio (kehitteillä)

Toimii selaimessa millä tahansa laitteella; kuvat pysyvät laitteella (selaimen IndexedDB), mitään ei lähetetä palvelimelle.

- Testiosoite: https://wzq77.github.io/Valokuvakirja/
- Kehitys: `npm run web` → http://127.0.0.1:5173
- Käännös: `npm run web:build` (→ `web/dist/`), julkaisu GitHub Pagesiin: `npm run web:deploy`
- Testit (Chromium + WebKit): `npm run web:test -- kuva1.HEIC kuva2.JPG …` (tuonti) ja
  `npm run web:test-editor -- kuva1 … kuva5` (editori; `PHONE=1` = puhelimen kokoinen ikkuna, `TEST_URL=…` = testaa julkaistua sivua)

Valmiina:
- Vaihe 3a: kuvien tuonti (JPG, PNG, HEIC – myös uusien iPhonejen), päivämäärä ja sijainti EXIFistä,
  paikannimi offline, painokokoinen kuva (3600 px) ja pikkukuva, tallennus selaimeen, tuplien tunnistus.
- Vaihe 3b: editori kuten Macissa – päivämäärä (muutos järjestää kuvan uudelleen), paikka (uusi nimi tarjotaan
  saman paikan muille kuville), teksti, väliotsikot ja loppumerkit, sivujako, poisto/palautus ja lopullinen poisto,
  suodatin „vain ilman tekstiä”; puhelimella kentät allekkain. Muokkaussäännöt ovat yhteiset Mac-editorin kanssa
  (`src/core/edit.ts`).

### Lisenssit ja lähteet
- Paikannimet: [GeoNames](https://www.geonames.org/) (CC BY 4.0), aineisto `web/public/geo/places.tsv` (tehty `scripts/build-places.ts`:llä)
- HEIC-purku: libheif (`libheif-js`, LGPL-3.0) `heic-decode`-paketin kautta, ladataan erillisenä tiedostona vain tarvittaessa
- Fontit: Figtree, Libre Baskerville, Caveat (SIL OFL 1.1)
