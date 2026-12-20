// Mac-version kääre ytimen sivutukselle (src/core/pages.ts): asetukset CONFIGista.
import { SPEC } from "./config.js";
import { paginate as corePaginate } from "./core/pages.js";
import type { Page, Photo } from "./core/types.js";

export { byTime } from "./core/pages.js";
export const paginate = (photos: Photo[], oldPages: Page[] = []): Page[] => corePaginate(photos, oldPages, SPEC);
