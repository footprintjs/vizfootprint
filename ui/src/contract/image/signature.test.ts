/**
 * Which picture type the bytes carry the signature of — the WHATWG MIME
 * Sniffing patterns for the rasters, and an `<svg` document for SVG.
 *
 * | bytes                                              | read as   |
 * |----------------------------------------------------|-----------|
 * | PNG signature, JPEG `FF D8 FF`, `RIFF····WEBPVP`   | png, jpeg, webp |
 * | `RIFF····WAVE` (a sound), a GIF, three bytes        | none      |
 * | an SVG as text or bytes, with a BOM, an XML header, | svg       |
 * | a comment or white space before it                 |           |
 * | text that holds `<svg` but opens with prose; HTML   | none      |
 * | a PNG whose later bytes spell `<svg`                | png — the binary signatures are asked first |
 */
import { describe, expect, it } from 'vitest';
import { MEDIA_TYPES, signatureOf } from './signature.js';

const bytes = (...b: number[]): Uint8Array => new Uint8Array(b);
const text = (s: string): Uint8Array => new TextEncoder().encode(s);
const PNG_HEAD = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

describe('the signature of a picture', () => {
  it.each([
    ['png', 'png', bytes(...PNG_HEAD, 0, 0, 0, 13)],
    ['jpeg', 'jpeg', bytes(0xff, 0xd8, 0xff, 0xdb)],
    ['webp', 'webp', text('RIFF\u0010\u0000\u0000\u0000WEBPVP8L')],
    ['a RIFF sound', undefined, text('RIFF\u0010\u0000\u0000\u0000WAVEfmt ')],
    ['a gif', undefined, text('GIF89a')],
    ['a png cut short', undefined, bytes(...PNG_HEAD.slice(0, 7))],
    ['empty', undefined, bytes()],
    ['an svg as bytes', 'svg', text('<svg xmlns="http://www.w3.org/2000/svg"/>')],
    ['an svg with a BOM, a header and a comment', 'svg', text('\uFEFF  <?xml version="1.0"?><!-- made by hand --><svg/>')],
    ['a png whose later bytes spell <svg', 'png', Uint8Array.from([...PNG_HEAD, ...text('<svg>')])],
    ['html', undefined, text('<html><body></body></html>')],
  ] as const)('%s reads as %s', (_case, type, body) => {
    expect(signatureOf(body)).toBe(type);
  });

  it.each([
    ['an svg document', 'svg', '\n<svg viewBox="0 0 1 1"></svg>'],
    ['prose that mentions <svg', undefined, 'draw it with <svg> later'],
    ['plain text', undefined, 'hello'],
  ] as const)('a text that is %s reads as %s', (_case, type, body) => {
    expect(signatureOf(body)).toBe(type);
  });

  it('serves each type under its registered media type', () => {
    expect(MEDIA_TYPES).toEqual({ png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml' });
  });
});
