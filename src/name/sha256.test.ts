/**
 * sha256.test.ts — the hash is SHA-256: the NIST vectors, every length across
 * the padding edges, equality with `node:crypto` (a test may import it; the
 * source may not), and the fold equal to the whole for any chunking.
 */
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { bitLengthWords, sha256, sha256Fold } from './sha256.js';
import { below, chunking, seeded } from './generate.coverage.helpers.js';

const hex = (bytes: Uint8Array): string => Buffer.from(bytes).toString('hex');
const ascii = (text: string): Uint8Array => Uint8Array.from(text, (char) => char.charCodeAt(0));
const reference = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');
const randomBytes = (seed: number, n: number): Uint8Array => {
  const random = seeded(seed);
  return Uint8Array.from({ length: n }, () => below(random, 256));
};

describe('SHA-256: the NIST vectors (FIPS 180-4 examples, and the CSRC "one million a")', () => {
  it.each([
    ['the empty message', '', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
    ['"abc"', 'abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
    ['the 448-bit message', 'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq', '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'],
    [
      'the 896-bit message',
      'abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu',
      'cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1',
    ],
  ])('%s', (_name, message, digest) => {
    expect(hex(sha256(ascii(message)))).toBe(digest);
  });

  it('one million "a"', () => {
    expect(hex(sha256(new Uint8Array(1_000_000).fill(0x61)))).toBe('cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0');
  });
});

describe('SHA-256 equals node:crypto', () => {
  it('at every length from 0 to 300 bytes: both sides of 55/56 and 64 in one and in two blocks', () => {
    for (let n = 0; n <= 300; n++) {
      const bytes = randomBytes(n + 1, n);
      expect(hex(sha256(bytes)), `length ${n}`).toBe(reference(bytes));
    }
  });

  it('on 200 generated messages up to 5,000 bytes', () => {
    const random = seeded(7);
    for (let i = 0; i < 200; i++) {
      const bytes = randomBytes(1000 + i, below(random, 5000));
      expect(hex(sha256(bytes)), `seed ${1000 + i}`).toBe(reference(bytes));
    }
  });
});

describe('the fold is the whole, run to the end', () => {
  it('any chunking of a message gives its digest (empty chunks and chunks that straddle a block included)', () => {
    const random = seeded(11);
    for (let i = 0; i < 300; i++) {
      const bytes = randomBytes(5000 + i, below(random, 700));
      const fold = sha256Fold();
      for (const [start, end] of chunking(random, bytes.length)) fold.bytes(bytes.subarray(start, end));
      expect(hex(fold.digest()), `seed ${5000 + i}`).toBe(hex(sha256(bytes)));
    }
  });

  it('a finished fold refuses more bytes and a second digest, with a sentence', () => {
    const fold = sha256Fold();
    fold.bytes(ascii('abc'));
    fold.digest();
    expect(() => fold.bytes(ascii('d'))).toThrow('sha256Fold: this digest is already finished; start a new fold for more bytes.');
    expect(() => fold.digest()).toThrow('sha256Fold: the digest was already given; start a new fold to digest again.');
  });
});

describe('the length the padding ends with', () => {
  it.each([
    [0, 0, 0],
    [1, 0, 8],
    [0x1fffffff, 0, 0xfffffff8],
    // past 2^29 bytes the bit count needs the high word: a shift would cut it here
    [0x20000000, 1, 0],
    [0x20000001, 1, 8],
    [2 ** 32 + 3, 8, 24],
    [2 ** 40, 2 ** 11, 0],
  ])('%d bytes are the words (%d, %d)', (bytes, high, low) => {
    expect(bitLengthWords(bytes)).toEqual([high, low]);
  });
});
