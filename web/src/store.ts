// Kirjan tila selaimessa ja tallennus IndexedDB:hen. Muokkaussäännöt ovat ytimessä (src/core/edit.ts).
import { specFromSettings } from "../../src/core/spec.js";
import type { Book } from "../../src/core/types.js";
import { emptyBook, loadAutoPlaces, loadBook, saveAutoPlaces, saveBook } from "./db.js";

export const state = {
  book: emptyBook() as Book,
  autoPlaces: new Set<string>(), // automaattisesti haetut paikannimet
};

export const spec = () => specFromSettings(state.book.settings);

export async function load() {
  state.book = await loadBook();
  state.autoPlaces = new Set(await loadAutoPlaces());
}

// Tallennukset jonossa, jottei vanhempi tallennus jää viimeiseksi
let queue: Promise<unknown> = Promise.resolve();
export function save(): Promise<void> {
  const p = queue.then(() => Promise.all([saveBook(state.book), saveAutoPlaces(state.autoPlaces)])).then(() => {});
  queue = p.catch(() => {});
  return p;
}
