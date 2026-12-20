import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// Selainversio. Ajo: npm run web (kehitys), npm run web:build (→ web/dist)
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  base: "./", // suhteelliset polut: toimii GitHub Pagesissa (/Valokuvakirja/) ja paikallisesti
  build: { outDir: "dist", emptyOutDir: true, target: "es2022", chunkSizeWarningLimit: 2100 }, // HEIC-dekooderi (libheif-wasm, ~2 Mt) ladataan vain tarvittaessa
  server: { host: "127.0.0.1", port: 5173 },
  preview: { host: "127.0.0.1", port: 4173 },
});
