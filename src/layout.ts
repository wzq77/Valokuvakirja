// Mac-version kääre ytimen taitolle (src/core/layout.ts): mitat ja tyyli CONFIGista,
// kuvapolut out/-kansion suhteen (../data/img/…).
import { CONFIG, SPEC } from "./config.js";
import { documentHtml as coreDocumentHtml, themeOf, type LayoutCtx } from "./core/layout.js";
import { pageSize } from "./core/spec.js";
import type { Page, Photo } from "./core/types.js";

export { themeOf, justify, pageHtml, themeCss, esc } from "./core/layout.js";
export const { W, H } = pageSize(SPEC);

export const nodeCtx = (themeName?: string): LayoutCtx => ({
  spec: SPEC,
  theme: themeOf(themeName ?? SPEC.theme),
  src: (p) => `../${CONFIG.dataDir}/${p.file}`,
});

export const documentHtml = (pages: (Page | null)[], byId: Map<string, Photo>, title: string, firstIndex = 0, themeName?: string) =>
  coreDocumentHtml(pages, byId, title, nodeCtx(themeName), firstIndex);
