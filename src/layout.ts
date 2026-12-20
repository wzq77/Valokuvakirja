// Mac-version kääre ytimen taitolle (src/core/layout.ts): mitat ja tyyli CONFIGista,
// kuvapolut out/-kansion suhteen (../data/img/…).
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { CONFIG, SPEC } from "./config.js";
import type { FontUrl } from "./core/fonts.js";
import { documentHtml as coreDocumentHtml, themeOf, type LayoutCtx } from "./core/layout.js";
import { pageSize } from "./core/spec.js";
import type { Page, Photo } from "./core/types.js";

export { themeOf, justify, pageHtml, themeCss, esc } from "./core/layout.js";
export const { W, H } = pageSize(SPEC);

// Fonttitiedostot suoraan node_modulesista (file://)
const require = createRequire(import.meta.url);
export const nodeFontUrl: FontUrl = (f) => pathToFileURL(require.resolve(`${f.pkg}/files/${f.file}`)).href;

export const nodeCtx = (themeName?: string): LayoutCtx => ({
  spec: SPEC,
  theme: themeOf(themeName ?? SPEC.theme),
  src: (p) => `../${CONFIG.dataDir}/${p.file}`,
  fontUrl: nodeFontUrl,
});

export const documentHtml = (pages: (Page | null)[], byId: Map<string, Photo>, title: string, firstIndex = 0, themeName?: string) =>
  coreDocumentHtml(pages, byId, title, nodeCtx(themeName), firstIndex);
