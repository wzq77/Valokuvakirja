# Valokuvakirja

Valokuvakirjan taitto omista kuvista: jokaisen kuvan yhteyteen päivämäärä, paikka ja oma teksti,
väliotsikot tapahtumille ja automaattinen sivujako. Tulos on painovalmiita sivukuvia (JPG), jotka tuodaan
kuvakirjapalvelun editoriin. Ensimmäinen tuote: **Kuvatkirjaksi.fi, Select A4 vaaka, kovakantinen**.

Ohjelmasta on kaksi versiota, joilla on yhteinen ydin (`src/core/`):

| | Selainversio | Mac-/Node-versio |
|---|---|---|
| Käyttö | https://wzq77.github.io/Valokuvakirja/ – millä tahansa laitteella | komentorivi + paikallinen editori |
| Kuvat | pysyvät laitteella (selaimen tallennustila) | kansio `photos/` |
| Tila | kehitteillä: tuonti ja editori valmiina | valmis, käytössä |

## Selainversio

Avaa https://wzq77.github.io/Valokuvakirja/ (myös iPhonella ja iPadilla). Mitään ei lähetetä palvelimelle:
kuvat, tekstit ja asetukset tallentuvat vain kyseisen laitteen selaimeen.

1. **+ Lisää kuvia** tai vedä kuvat sivulle (JPG, PNG, HEIC). Päivämäärä ja sijainti luetaan kuvan tiedoista,
   paikannimi haetaan offline-aineistosta (lähin vähintään 1000 asukkaan paikka).
   - iPhone: valitse kuvat *Tiedostot*-sovelluksesta, niin sijainti säilyy varmimmin.
2. Muokkaa kuvakorteissa päivämäärää, paikkaa ja tekstiä. Päivämäärän muutos siirtää kuvan oikeaan kohtaan.
3. Lisää väliotsikot kuvien väliin (**+ väliotsikko tästä**, **⏎ alue päättyy tähän**). Sivujako näkyy listassa.
4. **Poista kirjasta** siirtää kuvan sivun loppuun, josta sen voi palauttaa tai poistaa lopullisesti.

Tulossa: sivujen esikatselu ja JPG-sivut ZIP-tiedostona (3c), asetukset ja kansityökalu (3d),
projektin tallennus ja siirto laitteelta toiselle (4), englanti ja asennettava sovellus (5).

### Kehitys

```sh
npm install
npm run web            # kehityspalvelin http://127.0.0.1:5173
npm run web:build      # → web/dist/
npm run web:deploy     # julkaisu GitHub Pagesiin (gh-pages-haara)
npm run web:test -- photos/kuva1.HEIC photos/kuva2.JPG …        # tuontitesti (Chromium + WebKit)
npm run web:test-editor -- photos/k1 photos/k2 … photos/k5      # editoritesti, vähintään 5 kuvaa
```

Testit ajetaan repon juuresta. `PHONE=1` = puhelimen kokoinen ikkuna, `TEST_URL=https://…` = testaa julkaistua
sivua, `BROWSERS=chromium` rajaa selaimen.

## Mac-/Node-versio

### Asennus (kerran)

Tarvitaan Node.js (testattu v26). Avaa Pääte (Terminal) tässä kansiossa:

```sh
npm install
npx playwright install chromium
```

### Työnkulku

1. **Kuvat** kansioon `photos/` (iPhonesta AirDropilla, valinta *Kaikki kuvadata*, jotta EXIF ja sijainti säilyvät).
2. **`npm run extract`** → `data/book.json`: päivämäärä, paikka (OpenStreetMap Nominatim) ja tyhjä teksti.
   Ajon voi toistaa: muokkaukset säilyvät, uudet kuvat lisätään ja sivujako tehdään uudelleen.
3. **`npm run edit`** → editori osoitteessa http://localhost:4321: tekstit, päivämäärät, paikat, väliotsikot,
   kuvien lisäys ja poisto. Tallentaa suoraan `data/book.json`-tiedostoon. Lopetus: Ctrl+C.
   - **Tee sivu** näyttää yhden valmiin sivun, **Tee kaikki sivut** tekee koko kirjan (kuten `npm run images`).
4. **`npm run images`** → painovalmiit kuvat:

   | Kansio | Sisältö | Koko |
   |---|---|---|
   | `out/sivut-jpg/` | `sivu-001.jpg` … | 3543 × 2551 px = 300 × 216 mm @ 300 dpi |
   | `out/aukeamat-jpg/` | `aukeama-02-03.jpg` … | 7016 × 2551 px = 594 × 216 mm @ 300 dpi |

   Esikatselu: `out/sivut.html`. Kuvissa on 3 mm leikkuuvara joka reunassa.
5. **Kansi:** `npx tsx src/coverjpg.ts takakansi.jpg etukansi.jpg "Teksti selkään"` → `out/kansi.jpg`
   (koko ylivetokansi, 7902 × 3118 px; selkämysteksti pystyssä).

Muut komennot: `npm run sort` (pelkkä sivujako uudelleen, varmuuskopio `data/book.ennen-jarjestysta.json`),
`npm run check` (tarkistaa, ettei mikään vuoda sivun tai kehyksen yli; `THEME=ilta npm run check` muille tyyleille),
`npm run render` / `npm run cover` (PDF:t Oma PDF -tilaukseen, ei yleensä tarpeen).

### Kuvatkirjaksi-editorissa

1. Tee Select A4 vaaka -kirja ja lisää sivuja tarvittava määrä.
2. Tuo sivu- tai aukeamakuvat ja aseta ne koko sivun tai aukeaman taustaksi niin, että ne täyttävät myös leikkuuvaran.
3. Ensimmäinen ja viimeinen sivu ovat yksittäisiä: käytä niille `sivut-jpg`-kuvia.
4. Kansi: tuo `out/kansi.jpg` koko kannen taustaksi.

### Kirjan asetukset

Asetukset ovat `data/book.json`-tiedoston alussa kohdassa `settings` (puuttuva = oletus), esimerkiksi:

```json
"settings": { "title": "Joulukansio 2026", "product": "kuvatkirjaksi-select-a4-vaaka", "theme": "galleria", "photosPerPage": 3 }
```

- `theme`: `klassinen`, `galleria`, `polaroid` tai `ilta`
- `photosPerPage`: tavoite kuvia/sivu (1–6); lisäksi marginaalit, kuvaväli, `cropPhotos` ja `balance`
  (ks. `src/core/spec.ts`). Muutos tulee voimaan, kun komento tai editori käynnistetään uudelleen.

Tutut osoitteet (esim. koti) editorin paikkaehdotuksiin: kopioi `known-places.example.json` nimelle
`known-places.json` ja muokkaa. Tiedosto ei mene gittiin.

### Kuvien ja sivujen kentät (`data/book.json`)

| Kenttä | Selitys |
|---|---|
| `text` | Oma teksti |
| `dateText`, `place` | Valmiiksi täytetyt, muokattavissa |
| `showMeta` | `false` piilottaa päivämäärän ja paikan |
| `section` | Väliotsikko, joka alkaa tästä kuvasta (aloittaa uuden sivun) |
| `sectionEnd` | `true`: edellinen väliotsikkoalue päättyy ennen tätä kuvaa |
| `removed` | `true`: kuva ei tule kirjaan (palautettavissa editorissa) |
| `layout` (sivu) | `auto` tai kiinteä ruudukko `1`–`6`, `3L` |

### Mitat

- **Sivu:** 294 × 210 mm + 3 mm leikkuuvara, 24–80 sivua.
- **Kansi:** 22 + 308 + 9 + 308 + 22 = 669 × 264 mm (taitevara 22 mm).

## Kuvatekstit tekoälyllä (Claude Code)

Avaa kansio VS Codessa ja pyydä Claude Codelta esimerkiksi:

> Käy läpi data/book.json ja katso kuvat kansiosta data/img. Kirjoita jokaiselle kuvalle, jonka text-kenttä on tyhjä,
> lyhyt lämmin suomenkielinen kuvateksti (max 8 sanaa). Älä muuta muita kenttiä.

## Rakenne

- `src/core/` – ydin ilman Node-riippuvuuksia: tuoteprofiilit (`spec.ts`), sivujako (`pages.ts`), taitto (`layout.ts`),
  muokkaussäännöt (`edit.ts`), tyylit (`themes.ts`), fontit (`fonts.ts`)
- `src/` – Mac-/Node-versio (extract, editori, sivukuvat, kansi)
- `web/` – selainversio (Vite + TypeScript)
- Henkilökohtaiset tiedostot eivät ole gitissä: `photos/`, `data/`, `out/`, `known-places.json`

## Palaute ja yhteydenotot

Virheilmoitukset, kysymykset ja ideat: avaa uusi issue osoitteessa
https://github.com/wzq77/Valokuvakirja/issues (vaatii GitHub-tunnuksen). Kerro mielellään, millä laitteella ja
selaimella ongelma tuli vastaan. Muutosehdotukset koodiin voi lähettää pull requestina.

Älä liitä issueihin omia kuviasi tai muita henkilötietoja: keskustelut ovat julkisia.

## Lisenssit ja lähteet

- Paikannimet (selainversio): [GeoNames](https://www.geonames.org/) (CC BY 4.0), `web/public/geo/places.tsv`
  (tehty `scripts/build-places.ts`:llä); Mac-versio: © OpenStreetMap-tekijät (Nominatim)
- HEIC-purku: libheif (`libheif-js`, LGPL-3.0) `heic-decode`-paketin kautta, ladataan vain tarvittaessa
- Fontit: Figtree, Libre Baskerville, Caveat (SIL OFL 1.1)
