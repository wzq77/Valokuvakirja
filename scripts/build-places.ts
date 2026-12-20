// Tekee selainversion offline-paikannimiaineiston GeoNamesin tiedostoista (CC BY 4.0, geonames.org).
// Lataa ensin: https://download.geonames.org/export/dump/cities1000.zip (pura) ja admin1CodesASCII.txt
// Ajo: npx tsx scripts/build-places.ts cities1000.txt admin1CodesASCII.txt
// Tulos: web/public/geo/places.tsv – 1. rivi JSON {"US.AZ":"Arizona",…}, sitten nimi⇥lat⇥lon⇥maa⇥alue
import fs from "node:fs";

const [citiesFile, adminFile] = process.argv.slice(2);
if (!citiesFile || !adminFile) throw new Error("Käyttö: npx tsx scripts/build-places.ts cities1000.txt admin1CodesASCII.txt");

const admin: Record<string, string> = {};
for (const line of fs.readFileSync(adminFile, "utf8").split("\n")) {
  const [code, name] = line.split("\t");
  if (code && name) admin[code] = name;
}

const usedAdmin: Record<string, string> = {};
const rows: string[] = [];
for (const line of fs.readFileSync(citiesFile, "utf8").split("\n")) {
  const f = line.split("\t");
  if (f.length < 15) continue;
  const [name, lat, lon, cc, a1] = [f[1], Number(f[4]), Number(f[5]), f[8], f[10]];
  if (!name || !cc || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
  const key = `${cc}.${a1}`;
  if (admin[key]) usedAdmin[key] = admin[key];
  rows.push([name.replace(/\t/g, " "), lat.toFixed(3), lon.toFixed(3), cc, admin[key] ? a1 : ""].join("\t"));
}
fs.mkdirSync("web/public/geo", { recursive: true });
fs.writeFileSync("web/public/geo/places.tsv", JSON.stringify(usedAdmin) + "\n" + rows.join("\n") + "\n");
console.log(`${rows.length} paikkaa → web/public/geo/places.tsv (${(fs.statSync("web/public/geo/places.tsv").size / 1e6).toFixed(1)} MB)`);
