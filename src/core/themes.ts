// Kirjan ulkoasut (tyylit). Valinta: BookSpec.theme (src/core/spec.ts; Mac-versiossa CONFIG.theme).
// Fontit ovat avoimia ja kulkevat mukana (src/core/fonts.ts). Kaikki mitat mm, fonttikoot pt.
import { HAND, SANS, SERIF } from "./fonts.js";

export type Theme = {
  label: string;
  pageBg: string; // sivun tausta (ulottuu leikkuuvaraan asti)
  // Väliotsikko
  titleFont: string;
  titleSize: number;
  titleWeight: number;
  titleStyle: "normal" | "italic";
  titleCase: "none" | "uppercase";
  titleTracking: number; // em
  titleAlign: "left" | "center";
  titleColor: string;
  titleRule: string | null; // lyhyt viiva otsikon alla (väri) tai null
  // Päivämäärä ja paikka
  metaFont: string;
  metaSize: number;
  metaColor: string;
  metaTracking: number;
  iconColor: string;
  // Oma kuvateksti
  textFont: string;
  textSize: number;
  textStyle: "normal" | "italic";
  textColor: string;
  textCharEm: number; // merkin keskileveys (em) rivitysarvioon (mitattu × varmuusmarginaali)
  // Kehys: tyhjä tila kuvan ympärillä (kuvateksti on kehyksen sisällä kuvan alla)
  frame: {
    pad: number; // sivut ja yläreuna
    padBottom: number; // alareuna kuvatekstin alla
    bg: string;
    shadow: string; // CSS box-shadow (ei vaikuta mittoihin), "none" = ei varjoa
    radius: number;
    tilt: number; // pieni kallistus asteina (vuorotellen ±), 0 = suorassa
  };
  imgRadius: number;
  numFont: string;
  numColor: string;
};

const NOFRAME = { pad: 0, padBottom: 0, bg: "transparent", shadow: "none", radius: 0, tilt: 0 };

export const THEMES: Record<string, Theme> = {
  // Lämmin norsunluu, klassinen kirjaintyyppi, kursiivit kuvatekstit, kultainen viiva
  klassinen: {
    label: "Klassinen",
    pageBg: "#faf7f1",
    titleFont: SERIF,
    titleSize: 19.5, titleWeight: 400, titleStyle: "normal", titleCase: "none", titleTracking: 0.01,
    titleAlign: "left", titleColor: "#2b2520", titleRule: "#b59a6d",
    metaFont: SANS, metaSize: 7.2, metaColor: "#857a6e", metaTracking: 0.06, iconColor: "#b59a6d",
    textFont: SERIF, textSize: 8.6, textStyle: "italic", textColor: "#2b2520", textCharEm: 0.67,
    frame: NOFRAME, imgRadius: 0,
    numFont: SERIF, numColor: "#a39684",
  },
  // Taidegalleria: valkoiset paspartuut harmaalla taustalla, harvennetut versaaliotsikot
  galleria: {
    label: "Galleria",
    pageBg: "#ebe9e4",
    titleFont: SANS,
    titleSize: 14, titleWeight: 500, titleStyle: "normal", titleCase: "uppercase", titleTracking: 0.32,
    titleAlign: "center", titleColor: "#3a3835", titleRule: null,
    metaFont: SANS, metaSize: 8.4, metaColor: "#6f6c67", metaTracking: 0.05, iconColor: "#a8a49d",
    textFont: SANS, textSize: 10.8, textStyle: "normal", textColor: "#2e2c29", textCharEm: 0.54,
    frame: { pad: 2, padBottom: 2, bg: "#ffffff", shadow: "0 0.25mm 1.2mm rgba(0,0,0,.14)", radius: 0, tilt: 0 },
    imgRadius: 0,
    numFont: SANS, numColor: "#8f8b85",
  },
  // Polaroid-kuvat pellavan värisellä pohjalla, käsialafontti, kuvat hieman vinossa
  polaroid: {
    label: "Polaroid",
    pageBg: "#e6dfd2",
    titleFont: HAND,
    titleSize: 34, titleWeight: 700, titleStyle: "normal", titleCase: "none", titleTracking: 0,
    titleAlign: "left", titleColor: "#3a332d", titleRule: null,
    metaFont: SANS, metaSize: 6.6, metaColor: "#857b70", metaTracking: 0.04, iconColor: "#b2a797",
    textFont: HAND, textSize: 14.5, textStyle: "normal", textColor: "#2f2925", textCharEm: 0.37,
    frame: { pad: 2.6, padBottom: 4.5, bg: "#fdfbf7", shadow: "0 0.5mm 1.8mm rgba(60,45,30,.25)", radius: 0.4, tilt: 0.8 },
    imgRadius: 0,
    numFont: HAND, numColor: "#8f8578",
  },
  // Tumma ilta: kuten puhelimen kuvakortti – tumma pohja, pyöristetyt kulmat, vaaleat tekstit
  ilta: {
    label: "Ilta (tumma)",
    pageBg: "#1c1c1e",
    titleFont: SANS,
    titleSize: 20, titleWeight: 600, titleStyle: "normal", titleCase: "none", titleTracking: 0.01,
    titleAlign: "left", titleColor: "#f5f5f7", titleRule: null,
    metaFont: SANS, metaSize: 8, metaColor: "#ececf0", metaTracking: 0.01, iconColor: "#8e8e93",
    textFont: SANS, textSize: 9, textStyle: "normal", textColor: "#a1a1a6", textCharEm: 0.54,
    frame: NOFRAME, imgRadius: 2.2,
    numFont: SANS, numColor: "#6e6e73",
  },
};
