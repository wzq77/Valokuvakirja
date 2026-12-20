# Valokuvakirja – projektin tausta (Claude Codelle)

Vastaa suomeksi. Käyttäjä on kehittäjä, mutta Mac on hänelle uusi: anna Mac-ohjeet vaihe vaiheelta.

## Tavoite
Vuoden 2025 valokuvakirja (~197 kuvaa). Jokaisen kuvan yhteyteen päivämäärä, paikka ja oma teksti.
Kirja tilataan **Kuvatkirjaksi.fi**:stä, **Select A4 vaaka, kovakantinen**, käyttäen **Kuvatkirjaksi-editoria**
(Oma PDF -tilaus on kallis ja hidas, joten sitä ei käytetä).

## Valittu ratkaisu
Skripti taittaa sivut valmiiksi ja tekee niistä JPG-kuvat. Käyttäjä tuo editoriin koko sivun tai aukeaman kokoisina kuvina.

Työnkulku:
1. `photos/` – kuvat iPhonesta (AirDrop, "Kaikki kuvadata")
2. `npm run extract` → `data/book.json` (EXIF-päivämäärä, paikka Nominatimilla, tyhjä `text`). Ajo on turvallinen toistaa: muokkaukset säilyvät. Sivutus tehdään aina uudelleen (src/core/pages.ts): kuvat aikajärjestykseen, väliotsikko = kuvan `section`-kenttä (alkaa siitä kuvasta, jatkuu seuraavaan väliotsikkoon tai loppumerkkiin `sectionEnd: true`, josta alkaa otsikoton ryhmä), jokainen väliotsikko aloittaa uuden sivun, ryhmä jaetaan tasaisesti 1–6 kuvan sivuille (tavoite `photosPerPage`, pyöristys lähimpään). Poistettu väliotsikko tallennetaan `""`:ksi (muuten vanhat sivuotsikot palaisivat). Käsin asetettu `layout` säilyy vain, jos sivun kuvat pysyvät samoina. `npm run sort` sivuttaa pelkän book.jsonin (varmuuskopio `data/book.ennen-jarjestysta.json`).
3. Käyttäjä muokkaa `data/book.json`: `text`, `dateText`, `place`, `showMeta`, `fit`, `focus`; `section` (väliotsikko); sivut: `layout` (auto/1/2/3/3L/4/5/6)
   - Helpoiten: `npm run edit` → selaineditori http://localhost:4321 (src/editor.ts): kuva, pvm, paikka, teksti, väliotsikot kuvien väliin („+ väliotsikko tästä”, „⏎ alue päättyy tähän”), sivujaon näyttö, pvm-kentän muutos (muodot 24.12.2025 / 24.12. / 24.12.2025 18.30) päivittää `date`:n + `dateManual: true` (extract ei korvaa) ja järjestää kuvan uudelleen (väliotsikko jää paikalleen), „+ Lisää kuvia” / vedä ja pudota (tallentuu photos/-kansioon, sama tiedosto ei tuplaannu, nimikonflikti → `nimi (2).HEIC`), „Poista kirjasta” (`removed: true`, tiedosto jää photos/-kansioon, palautus editorin lopusta; poistetun kuvan väliotsikko siirtyy seuraavalle kuvalle ja `markerFrom` palauttaa sen); tallentaa suoraan book.jsoniin. Tutut osoitteet `known-places.json` (ehdotuslista, ei gitissä; malli `known-places.example.json`, luetaan `CONFIG.knownPlaces`iin). Kun paikannimeä muokataan, editori tarjoaa uutta nimeä kuville, joilla oli sama vanha nimi, sekä ≤100 m päässä otetuille (lähellä olevia käsin nimettyjä ei korvata).
   - Editorin sivujakoviivan „Tee sivu” tekee yhden sivun JPG:n (src/pagejpg.ts, sama tulos kuin images) ja näyttää sen leikkuuviivan kanssa. Taitto on src/core/layout.ts:ssä (Mac-kääre src/layout.ts; käyttävät render.ts ja pagejpg.ts).
   - „Tee kaikki sivut” (editorin yläpalkki) = sama kuin `npm run images` (pagejpg.ts `renderAllPages`, ~3 min / 62 sivua); valmiita sivuja selataan esikatselussa nuolinäppäimillä.
4. `npm run images` → `out/sivut-jpg/` (3543×2551 px, 300×216 mm @300 dpi, 3 mm leikkuuvara) ja `out/aukeamat-jpg/` (7016×2551 px; sivut 2–3, 4–5…; sivu 1 ja viimeinen yksittäisiä)
5. Esikatselu: `out/sivut.html` (images tekee sen; render.ts:ää tarvitaan vain PDF:iin)

Myös `npm run render` / `npm run cover` tekevät PDF:t (Oma PDF -reitti, ei käytössä).

## Rakenne (yleiskäyttöinen versio tulossa)
- Suunta (päätetty 2026-12-20): selaimessa toimiva verkkosovellus kenelle tahansa (GitHub Pages, kuvat pysyvät laitteella), suomi + englanti, useita painotuotteita. Mac-versio (npm run edit/images) säilyy toimivana. Vaiheet: 1 ydin ✔ → 2 yleistys ✔ (toinen painotuote vielä lisäämättä) (tuoteprofiilit, avoimet fontit, asetukset käyttöliittymään) → 3 selainsovellus → 4 projektin tallennus/siirto → 5 julkaisu + kielet. Varmista isommat suunnitelmat käyttäjältä ennen toteutusta.
- Vaihe 3 (päätetty 2026-12-20): `web/` (Vite + TypeScript, ei UI-kirjastoa, Mac-editorin käyttöliittymä siirretään moduuleiksi), tallennus IndexedDB, HEIC-dekooderi vain tarvittaessa, paikannimet offline (GeoNames cities1000, CC BY). Piirto canvasille ytimen „sivumallista” (kuvien paikat + mitatut tekstirivit, esikatselu ja JPG samasta mallista; iPhonen aukeamat JS-JPG-kooderilla rivi kerrallaan). ZIP-lataus. Osavaiheet 3a tuonti+tallennus → GitHub Pages -testiosoite, 3b editori, 3c sivumalli+canvas+ZIP, 3d asetukset+kansityökalu. Vaiheen 3 jälkeen Macin `npm run images` siirtyy samaan canvas-piirtoon.
- Selainversio `web/` (vaiheet 3a ja 3b valmiit): `npm run web` (kehitys, :5173), `web:build`, `web:deploy` (scripts/deploy-pages.sh → gh-pages-haara, https://wzq77.github.io/Valokuvakirja/; repon on oltava julkinen, Pages yksityisestä vaatii GitHub Pron), `web:test -- kuvat…` ja `web:test-editor -- 5 kuvaa…` (Chromium + WebKit, käynnistää vite previewn :4173; aja repon juuresta, kuvapolut photos/…; `PHONE=1` puhelinkoko, `TEST_URL` julkaistu sivu). Moduulit: db.ts (IndexedDB; kuvat ArrayBufferina, koska WebKit ei tallenna Blobeja yksityisessä tilassa), importer.ts (exifr + core/photo.ts `exifTiffBlocks`, HEIC: selain itse tai heic-decode/libheif-wasm, 3600 px JPG 0.9 + 480 px pikkukuva), geo.ts (places.tsv: lähin ≥1000 asukkaan paikka ≤40 km; US/CA/AU → osavaltio, muut → maa Intl.DisplayNamesilla, kotimaa selaimen kielestä), i18n.ts, store.ts (kirjan tila + tallennusjono, `autoPlaces` = automaattiset paikannimet, jotka saa korvata), editor.ts (Mac-editorin käyttöliittymä TS:nä).
- Muokkaussäännöt `src/core/edit.ts` (updatePhoto/parseFiDate, setSection, setRemoved, deletePhoto, nearbyPlaces): yhteiset Mac-editorille (src/editor.ts) ja selaimelle. Muutokset näihin → tarkista, että Mac-editori toimii kuten ennen.
- WebKit-testi macOS 14:llä: uusin Playwright ei tue jäädytettyä WebKit-buildia 2251 → asenna playwright-core@1.58.2 erilliseen kansioon ja aja `WEBKIT_PW=<…/node_modules/playwright-core> WEBKIT_EXE=~/Library/Caches/ms-playwright/webkit_mac14_arm64_special-2251/pw_run.sh`.
- `src/core/` = ydin ilman Node-riippuvuuksia: `spec.ts` (tuoteprofiilit `PRODUCTS`, `BookSpec`, `makeSpec`), `pages.ts` (sivutus, ottaa spec-parametrin), `layout.ts` (taitto, `LayoutCtx` = spec + tyyli + kuvan osoite), `themes.ts`, `types.ts`. Ydin ei saa tuoda node:-moduuleja eikä CONFIGia.
- Fontit avoimia (OFL), npm-paketeista @fontsource: Figtree (sans, ent. Avenir Next), Libre Baskerville (serif), Caveat (käsiala); `src/core/fonts.ts` (`fontFaceCss`, `LayoutCtx.fontUrl`; Mac: file://-polku node_modulesiin). Kuvatekstien korkeusarvio rivittää sana kerrallaan; pvm+paikka-rivi siirtää paikan omalle rivilleen, jos ei mahdu.
- Kirjan asetukset ovat projektitiedostossa: `data/book.json` → `settings` (title, product, theme, photosPerPage, marginaalit, gap, cropPhotos, balance; puuttuva = oletus `DEFAULT_OPTIONS`). extract/sort/editori säilyttävät sen. Muutos voimaan uudelleenkäynnistyksellä.
- `npm run check` tarkistaa taiton selaimessa mitaten (ylitykset, vuotavat tekstit, päällekkäisyys); `THEME=ilta npm run check` muille tyyleille.
- Mac-version kääreet: `src/config.ts` (`SPEC` = tuote + tämän kirjan valinnat, `CONFIG` = SPEC + Node-asetukset), `src/layout.ts`, `src/pages.ts`, `src/types.ts`, `src/themes.ts` (uudelleenvienti).

## Mitat (src/config.ts)
- Sivu 294 × 210 mm, 24–80 sivua, marginaalit: ulko 8, sisä (sidonta) 14, ylä/ala 8 mm, kuvaväli 3,5 mm
- Automaattinen sivutus 3 kuvaa/sivu
- Ulkoasu: `SPEC.theme` = klassinen | galleria | polaroid | ilta (src/core/themes.ts: tausta, fontit (Macin omat), värit, kehykset). Kehys (`frame.pad/padBottom`) on mukana taittolaskennassa; kuvateksti kehyksen sisällä. Vertailukuvat out/tyylit/.
- Taitto ilman rajausta (`cropPhotos: false`, src/core/layout.ts `justify`): kuvat riveihin tai sarakkeisiin alkuperäisessä kuvasuhteessa (`ratio`-kenttä), kaikki jaot kokeillaan; pisteet = yhteispinta-ala × tasapainosakko (`BALANCE` 0.7: 0 = yksi iso + pikkukuvat, 1 = tasakokoiset); kuvatekstien korkeus arvioidaan merkkimäärästä. `fit`/`focus` vaikuttavat vain vanhaan ruudukkoon (`cropPhotos: true` tai sivun `layout` ≠ auto).
- Kansi 669 × 264 mm (22+308+9+308+22) – editorissa kansi tehdään editorin omilla työkaluilla
- Kansikuva: `npx tsx src/coverjpg.ts takakansi.jpg etukansi.jpg "Valokuvakirja 2026"` → `out/kansi.jpg` (7902×3118 px, koko ylivetokansi, kuvat keskellä paneeleja, selkämysteksti pystyssä). Tuodaan editoriin koko kannen taustaksi.
- Git: photos/, data/, out/ ja known-places.json eivät ole repossa (henkilökohtaista sisältöä).

## Tausta ja havainnot
- Kuvatkirjaksi-editorin .prj-tiedostot ovat salattuja SQLite-tietokantoja → niitä ei muokata.
- Mac: Node.js v26. exifr jätti FileHandlen auki virhetilanteessa → korjattu lukemalla tiedosto bufferiksi ennen `exifr.parse`a.
- exifr hylkää HEIC:t, joiden ftyp-laatikko > 50 tavua ("Unknown file format") → `readMeta` (src/extract.ts) etsii Exif-lohkon tiedostosta ja jäsentää sen erikseen.
- extract hakee `place`/`dateText`-kentät vain uusille kuville; olemassa olevan kuvan arvo (myös käsin tyhjennetty) säilyy. Kuvankäsittely on src/photo.ts:ssä (käyttävät extract ja editorin kuvien lisäys).
- Osalta kuvista (viestisovelluksista tallennetut, `Frame N.JPEG`) puuttuu EXIF → päivämäärä/paikka käsin book.jsoniin.

## Avoimet asiat
- Testaa editorissa yksi aukeama: täyttääkö kuva leikkuuvaran, hyväksyykö editori 7016 px leveän kuvan.
- Kuvatekstien luonnokset: lue `data/img/`-kuvat ja täytä tyhjät `text`-kentät (lyhyt, lämmin, max 8 sanaa), lisää tapahtumien alkuun sivulle `title`.
