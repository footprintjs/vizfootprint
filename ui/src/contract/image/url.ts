/**
 * THE ADDRESS AN `<img>` DRAWS THE PICTURE FROM — and the security rule that
 * picks it.
 *
 * An SVG can carry script. In an `<img>` it never runs, but a `blob:` URL is
 * same-origin: "open image in new tab", or any navigation to it, renders the
 * SVG as a document in the PAGE's origin, and its script runs there (stored
 * XSS). So an SVG is drawn from a `data:image/svg+xml;base64,…` URL instead:
 * browsers block top-level navigation to `data:` URLs, and a `data:` document
 * gets an opaque origin. A png, a jpeg and a webp cannot carry script, so they
 * use an object URL (`blob:`), which the panel revokes when it is done with it.
 */
import type { PictureType } from 'vizfootprint/def';

/** How an SVG's `data:` address begins (its media type is fixed: `./signature.ts` · `MEDIA_TYPES.svg`). */
const SVG_PREFIX = 'data:image/svg+xml;base64,';

/**
 * THE LARGEST SVG THE PANEL DRAWS, in bytes: 1,572,843.
 *
 * WHY: an SVG is drawn from a `data:` URL (above), and Chromium holds a URL to
 * 2 MiB (`url::kMaxURLChars`, 2,097,152 characters) — past it the address is
 * dropped when it crosses a process boundary, so the picture would fail with
 * no reason given. Base64 writes 4 characters per 3 bytes, so the limit is the
 * largest whole number of 3-byte groups whose address, prefix included, still
 * fits. Checked before the address is built (`./plan.ts`), so a larger file is
 * refused in words naming its size, never encoded.
 */
export const SVG_MAX_BYTES = Math.floor((2 * 1024 * 1024 - SVG_PREFIX.length) / 4) * 3;

export interface PictureUrl {
  readonly src: string;
  /** Let the address go: revokes an object URL; nothing to do for a `data:` URL. */
  release(): void;
}

/** The address for these bytes, or `undefined` for a raster picture in an environment that cannot make an object URL. */
export function pictureUrl(type: PictureType, body: Uint8Array | string, mediaType: string): PictureUrl | undefined {
  const bytes = typeof body === 'string' ? new TextEncoder().encode(body) : body;
  if (type === 'svg') return { src: `${SVG_PREFIX}${base64(bytes)}`, release: () => undefined };
  if (typeof URL.createObjectURL !== 'function') return undefined;
  const src = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mediaType }));
  return { src, release: () => URL.revokeObjectURL(src) };
}

/** Standard base64 of the bytes, built in chunks so a large file never meets the argument-count limit. */
function base64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
