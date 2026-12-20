// Käyttöliittymän tekstit. Vaiheessa 5 lisätään englanti; nyt vain suomi.
const fi = {
  appName: "Valokuvakirja",
  addPhotos: "+ Lisää kuvia",
  dropHere: "Pudota kuvat tähän",
  photosCount: "{n} kuvaa · {pages} sivua",
  empty: "Ei vielä kuvia. Lisää kuvat napista tai vedä ne tähän.",
  importing: "Tuodaan {i}/{n}: {name}",
  imported: "Lisätty {added} kuvaa{skipped}{failed}.",
  skipped: ", {n} oli jo kirjassa",
  failed: ", {n} epäonnistui",
  noDate: "ei päivämäärää",
  noPlace: "ei paikkaa",
  clearAll: "Tyhjennä kirja",
  confirmClear: "Poistetaanko kaikki kuvat ja tekstit tästä selaimesta? Tätä ei voi perua.",
  storage: "Tallennettu tähän selaimeen: {used}",
  storagePersisted: " (pysyvä)",
  iphoneHint:
    "Osasta kuvista puuttui sijainti. iPhonen kuvakirjasto voi poistaa sijainnin kuvista: valitse kuvat Tiedostot-sovelluksesta, niin sijainti säilyy.",
  geoCredit: "Paikannimet: GeoNames (CC BY 4.0)",
  dbError: "Selaimen tallennustila ei ole käytettävissä (esim. yksityinen selaus). Kuvat eivät säily.",
};
export type Key = keyof typeof fi;

export function t(key: Key, vars: Record<string, string | number> = {}): string {
  return fi[key].replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}
