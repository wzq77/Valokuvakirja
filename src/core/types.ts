import type { BookSettings } from "./spec.js";

export type Photo = {
  id: string; // alkuperäinen tiedostonimi
  file: string; // käsitelty JPG, polku dataDir:n suhteen
  date: string | null; // ISO-aika (järjestys perustuu tähän)
  dateManual?: boolean; // date asetettu editorissa päivämääräkentästä → extract ei korvaa sitä EXIF-ajalla
  dateText: string; // esim. "14.7.2025" – voit muokata
  place: string; // esim. "Levi, Kittilä" – voit muokata
  text: string; // oma teksti
  section?: string; // väliotsikko, joka alkaa tästä kuvasta (jatkuu seuraavaan väliotsikkoon tai loppumerkkiin)
  removed?: boolean;
  markerFrom?: string; // väliotsikko/loppumerkki siirtyi tähän poistetulta kuvalta (id) – palautuu sille palautettaessa // poistettu kirjasta (tiedosto jää photos/-kansioon, palautettavissa editorissa)
  sectionEnd?: boolean; // loppumerkki: edellinen väliotsikkoalue päättyy ennen tätä kuvaa (uusi sivu, ei otsikkoa)
  showMeta: boolean; // näytetäänkö päivämäärä ja paikka
  fit: "cover" | "contain"; // cover = rajaa täyteen, contain = koko kuva näkyviin
  focus: string; // rajauksen keskipiste, CSS object-position, esim. "50% 30%"
  orientation: "landscape" | "portrait" | "square";
  ratio?: number; // leveys / korkeus (käsitelty kuva) – taitto ilman rajausta käyttää tätä
  lat: number | null;
  lon: number | null;
};

export type Page = {
  layout: "auto" | "1" | "2" | "3" | "3L" | "4" | "5" | "6";
  photos: string[]; // kuvien id:t
  title?: string; // väliotsikko (tulee kuvien section-kentästä, ryhmän 1. sivulle)
};

export type Book = {
  settings?: BookSettings; // kirjan nimi, tuote, tyyli, kuvia/sivu… (puuttuva = oletus)
  photos: Photo[];
  pages: Page[];
};
