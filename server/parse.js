/** Re-exports the shared iHerb parser (electron/iherb.js, CommonJS) for the web helper. */
import iherb from '../electron/iherb.js';

export const { decode, splitTitle, parseProductPage, firstResultUrl, lookup, Blocked } = iherb;
