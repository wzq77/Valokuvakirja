// Kirjan mitat ja asetukset ilman Node-riippuvuuksia (käyttävät sekä Mac-versio että selainversio).
//
// Tuote (Product) = painon kirjatuote: sivukoko, leikkuuvara, sivumäärärajat ja kansi.
// BookSpec = tuote + käyttäjän valinnat (marginaalit, tyyli, kuvia/sivu…).

export type CoverSpec = {
  turnIn: number; // kääntövara (taittuu kansilevyn yli) mm
  panelW: number; // kansilevyn näkyvä leveys mm
  panelH: number; // kansilevyn näkyvä korkeus mm
  spine: number; // selkämys mm
  bleed: number;
};

export type Product = {
  id: string;
  name: string; // näyttönimi
  printer: string; // paino
  pageW: number; // sivun leikattu koko mm
  pageH: number;
  bleed: number; // leikkuuvara joka reunaan mm
  minPages: number;
  maxPages: number;
  cover: CoverSpec;
};

export const PRODUCTS: Record<string, Product> = {
  "kuvatkirjaksi-select-a4-vaaka": {
    id: "kuvatkirjaksi-select-a4-vaaka",
    name: "Select A4 vaaka, kovakantinen",
    printer: "Kuvatkirjaksi.fi",
    pageW: 294,
    pageH: 210,
    bleed: 3,
    minPages: 24,
    maxPages: 80,
    // 22 + 308 + 9 + 308 + 22 = 669 × 264 mm
    cover: { turnIn: 22, panelW: 308, panelH: 220, spine: 9, bleed: 3 },
  },
};

export const DEFAULT_PRODUCT = "kuvatkirjaksi-select-a4-vaaka";

export type BookSpec = Product & {
  // Marginaalit leikatusta reunasta mm
  marginOuter: number;
  marginInner: number; // sidonnan puoli
  marginTop: number;
  marginBottom: number;
  gap: number; // kuvien väli mm
  theme: string; // src/core/themes.ts
  cropPhotos: boolean; // false = kuvat alkuperäisessä kuvasuhteessa (rivitaitto), true = ruudukko, kuvat rajataan
  balance: number; // taiton tasapaino: 0 = yksi iso + pikkukuvat, 1 = tasakokoiset
  photosPerPage: number; // tavoite kuvaa/sivu
  maxPhotosPerPage: number;
};

export const DEFAULT_OPTIONS: BookOptions = {
  marginOuter: 8,
  marginInner: 14,
  marginTop: 8,
  marginBottom: 8,
  gap: 3.5,
  theme: "galleria",
  cropPhotos: false,
  balance: 0.7,
  photosPerPage: 3,
  maxPhotosPerPage: 6,
};

export type BookOptions = Omit<BookSpec, keyof Product>;

// Kirjan asetukset projektitiedostossa (book.json: "settings"). Kaikki kentät valinnaisia:
// puuttuva = oletus. Tuntemattomat kentät jätetään huomiotta.
export type BookSettings = Partial<BookOptions> & {
  title?: string; // kirjan nimi
  product?: string; // PRODUCTS-avain
};

export const DEFAULT_TITLE = "Valokuvakirja";

export function makeSpec(productId = DEFAULT_PRODUCT, options: Partial<BookOptions> = {}): BookSpec {
  const product = PRODUCTS[productId];
  if (!product) throw new Error(`Tuntematon tuote: ${productId}`);
  const picked = Object.fromEntries(
    Object.keys(DEFAULT_OPTIONS).filter((k) => (options as Record<string, unknown>)[k] !== undefined).map((k) => [k, (options as Record<string, unknown>)[k]]),
  );
  return { ...product, ...DEFAULT_OPTIONS, ...picked };
}

export const specFromSettings = (settings: BookSettings = {}, overrides: Partial<BookOptions> = {}) =>
  makeSpec(settings.product ?? DEFAULT_PRODUCT, { ...settings, ...overrides });

// Sivun koko leikkuuvaroineen mm
export const pageSize = (s: Pick<BookSpec, "pageW" | "pageH" | "bleed">) => ({ W: s.pageW + 2 * s.bleed, H: s.pageH + 2 * s.bleed });
