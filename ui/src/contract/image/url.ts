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

export interface PictureUrl {
  readonly src: string;
  /** Let the address go: revokes an object URL; nothing to do for a `data:` URL. */
  release(): void;
}

/** The address for these bytes, or `undefined` for a raster picture in an environment that cannot make an object URL. */
export function pictureUrl(type: PictureType, body: Uint8Array | string, mediaType: string): PictureUrl | undefined {
  const bytes = typeof body === 'string' ? new TextEncoder().encode(body) : body;
  if (type === 'svg') return { src: `data:${mediaType};base64,${base64(bytes)}`, release: () => undefined };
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
