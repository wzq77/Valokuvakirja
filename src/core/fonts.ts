// Avoimet fontit (SIL OFL 1.1), jotka kulkevat sovelluksen mukana npm-paketeista (@fontsource),
// jotta sivut näyttävät samalta kaikilla laitteilla. Tiedoston osoitteen antaa käyttäjä:
// Mac-versio file://-polun node_modulesiin, selainversio bundlerin URL:n.

export type FontFace = {
  family: string;
  pkg: string; // npm-paketti
  file: string; // tiedosto paketin files/-kansiossa
  weight: string; // esim. "400" tai "300 900" (muuttuva fontti)
  style: "normal" | "italic";
  range: string; // unicode-range
};

// Latin (myös ä, ö, å) ja latin-ext (esim. ł, ő, ș paikannimissä)
const LATIN =
  "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
const LATIN_EXT =
  "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF";

const both = (f: Omit<FontFace, "file" | "range">, file: (subset: string) => string): FontFace[] => [
  { ...f, file: file("latin"), range: LATIN },
  { ...f, file: file("latin-ext"), range: LATIN_EXT },
];

export const FONT_FACES: FontFace[] = [
  // Sans (korvaa Avenir Nextin): muuttuva paino 300–900
  ...both({ family: "Figtree", pkg: "@fontsource-variable/figtree", weight: "300 900", style: "normal" }, (s) => `figtree-${s}-wght-normal.woff2`),
  ...both({ family: "Figtree", pkg: "@fontsource-variable/figtree", weight: "300 900", style: "italic" }, (s) => `figtree-${s}-wght-italic.woff2`),
  // Serif (korvaa Baskervillen)
  ...(["normal", "italic"] as const).flatMap((style) =>
    ([400, 700] as const).flatMap((w) =>
      both({ family: "Libre Baskerville", pkg: "@fontsource/libre-baskerville", weight: String(w), style }, (s) => `libre-baskerville-${s}-${w}-${style}.woff2`),
    ),
  ),
  // Käsiala (korvaa Bradley Handin): muuttuva paino 400–700
  ...both({ family: "Caveat", pkg: "@fontsource-variable/caveat", weight: "400 700", style: "normal" }, (s) => `caveat-${s}-wght-normal.woff2`),
];

export const SANS = `"Figtree", sans-serif`;
export const SERIF = `"Libre Baskerville", serif`;
export const HAND = `"Caveat", cursive`;

export type FontUrl = (f: FontFace) => string;

export const fontFaceCss = (url: FontUrl, faces: FontFace[] = FONT_FACES) =>
  faces
    .map((f) => `@font-face { font-family: "${f.family}"; font-style: ${f.style}; font-weight: ${f.weight}; font-display: block;
  src: url("${url(f)}") format("woff2"); unicode-range: ${f.range}; }`)
    .join("\n");
