/**
 * WHAT THE BYTES ARE, read off their first bytes — never off a file name, and
 * never by decoding the image.
 *
 * The raster signatures are the ones the WHATWG MIME Sniffing standard's
 * "image type pattern matching algorithm" lists: PNG `89 50 4E 47 0D 0A 1A 0A`,
 * JPEG `FF D8 FF`, WebP `RIFF····WEBPVP`. That standard never sniffs SVG (it is
 * XML, and sniffing a script-capable type is how an upload becomes a page), so
 * an SVG is recognised only as a text document that opens with `<` and holds an
 * `<svg` element, and only after none of the binary signatures matched.
 */
import type { PictureType } from 'vizfootprint/def';

const RASTER: readonly { readonly type: Exclude<PictureType, 'svg'>; readonly pattern: readonly (number | null)[] }[] = [
  { type: 'png', pattern: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { type: 'jpeg', pattern: [0xff, 0xd8, 0xff] },
  // RIFF, four bytes of length (any), WEBPVP
  { type: 'webp', pattern: [0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50] },
];

const startsWith = (bytes: Uint8Array, pattern: readonly (number | null)[]): boolean =>
  bytes.length >= pattern.length && pattern.every((b, i) => b === null || bytes[i] === b);

/** A text that opens (after a byte-order mark and white space) with markup and carries an `<svg` element. */
const readsAsSvg = (text: string): boolean => /^\uFEFF?\s*</.test(text) && text.includes('<svg');

/** The picture type these bytes carry the signature of, or `undefined` when they carry none of the four. */
export function signatureOf(body: Uint8Array | string): PictureType | undefined {
  if (typeof body === 'string') return readsAsSvg(body) ? 'svg' : undefined;
  const raster = RASTER.find((r) => startsWith(body, r.pattern));
  if (raster !== undefined) return raster.type;
  return readsAsSvg(new TextDecoder().decode(body)) ? 'svg' : undefined;
}

/** The media type a blob of this picture type is served as — the one the browser needs to draw an SVG from a blob. */
export const MEDIA_TYPES: Readonly<Record<PictureType, string>> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};
