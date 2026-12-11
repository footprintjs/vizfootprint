/**
 * Checksum files in the format `sha256sum -c` and `shasum -a 512 -c` read: one line per archive,
 * the hex digest, two spaces, the file name; sorted by name, ending in a newline.
 */
import { createHash } from 'node:crypto';

/** The file each algorithm's lines go in, beside the archives. */
export const CHECKSUM_FILES = Object.freeze({ sha256: 'SHA256SUMS', sha512: 'SHA512SUMS' });

/**
 * @param {{ filename: string, bytes: Uint8Array }[]} archives
 * @param {'sha256' | 'sha512'} algorithm
 */
export function checksumText(archives, algorithm) {
  return [...archives]
    .sort((a, b) => (a.filename < b.filename ? -1 : a.filename > b.filename ? 1 : 0))
    .map(({ filename, bytes }) => `${createHash(algorithm).update(bytes).digest('hex')}  ${filename}\n`)
    .join('');
}
