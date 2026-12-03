/**
 * SHA-256 (FIPS 180-4), synchronous, in plain TypeScript — over bytes, whole or
 * folded as they arrive.
 *
 * WHY OUR OWN: every name this library writes is computed on a synchronous
 * path (`buildDashboard`, the delta door, one row at a time) or over a body
 * that is never held whole (`../source/fold/README.md`). WebCrypto's `digest`
 * is asynchronous and takes one whole buffer, and `node:crypto` would put a
 * Node builtin in the browser doors (`../../PACKAGING.md`, Law 3). So the one
 * strong hash is this file: no import, no platform call.
 *
 * ONE HASH, TWO DOORS, as the old check was: {@link sha256} is
 * {@link sha256Fold} run to the end, so a body folded in pieces gets the digest
 * the whole body would.
 */

/** The 64 round constants: the first 32 bits of the fractional parts of the cube roots of the first 64 primes. */
const K = new Int32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/** The initial hash value: the first 32 bits of the fractional parts of the square roots of the first 8 primes. */
const INITIAL = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19] as const;

/** 2^29: a byte count divided by it is the high 32 bits of the bit count. */
const HIGH_WORD = 0x20000000;

/**
 * The message length the padding ends with, in bits, as two 32-bit words (high,
 * low). The high word is taken by division, never a shift: a shift reads only
 * the low 32 bits of the count, so `byteCount >>> 29` is wrong past 4 GiB.
 */
export function bitLengthWords(byteCount: number): readonly [number, number] {
  return [Math.floor(byteCount / HIGH_WORD), (byteCount % HIGH_WORD) * 8];
}

/**
 * The last one or two blocks of a message: the `filled` bytes of `block` not
 * yet compressed, one 1 bit, zeros up to 56 bytes into a block, then the
 * length of the whole message (`total` bytes) in bits as a 64-bit big-endian
 * number. Its own function so a test can hand it a counted length past 2^29
 * bytes (the first that needs the high word) without hashing that many; it is
 * not on the folder's barrel.
 */
export function finalBlocks(block: Uint8Array, filled: number, total: number): Uint8Array {
  const [high, low] = bitLengthWords(total);
  const tail = new Uint8Array(filled < 56 ? 64 : 128);
  tail.set(block.subarray(0, filled), 0);
  tail[filled] = 0x80;
  const end = tail.length;
  tail[end - 8] = high >>> 24;
  tail[end - 7] = high >>> 16;
  tail[end - 6] = high >>> 8;
  tail[end - 5] = high;
  tail[end - 4] = low >>> 24;
  tail[end - 3] = low >>> 16;
  tail[end - 2] = low >>> 8;
  tail[end - 1] = low;
  return tail;
}

/** A digest in flight: push bytes in arrival order, then ask once. */
export interface Sha256Fold {
  /** A chunk of the message, in arrival order. Refused after {@link Sha256Fold.digest}. */
  bytes(chunk: Uint8Array): void;
  /** The 32-byte digest of everything pushed. Asked once: the fold is finished after it. */
  digest(): Uint8Array;
}

/** The message schedule, shared: `compress` fills and reads it within one synchronous call. */
const w = new Int32Array(64);

/** One 64-byte block of `data` at `offset` into the running state. */
function compress(state: Int32Array, data: Uint8Array, offset: number): void {
  for (let i = 0; i < 16; i++) {
    const at = offset + i * 4;
    w[i] = (data[at]! << 24) | (data[at + 1]! << 16) | (data[at + 2]! << 8) | data[at + 3]!;
  }
  for (let i = 16; i < 64; i++) {
    const a = w[i - 15]!;
    const b = w[i - 2]!;
    const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
    const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
    w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) | 0;
  }
  let a = state[0]!;
  let b = state[1]!;
  let c = state[2]!;
  let d = state[3]!;
  let e = state[4]!;
  let f = state[5]!;
  let g = state[6]!;
  let h = state[7]!;
  for (let i = 0; i < 64; i++) {
    const s1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
    const t1 = (h + s1 + ((e & f) ^ (~e & g)) + K[i]! + w[i]!) | 0;
    const s0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
    const t2 = (s0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
    h = g;
    g = f;
    f = e;
    e = (d + t1) | 0;
    d = c;
    c = b;
    b = a;
    a = (t1 + t2) | 0;
  }
  state[0] = (state[0]! + a) | 0;
  state[1] = (state[1]! + b) | 0;
  state[2] = (state[2]! + c) | 0;
  state[3] = (state[3]! + d) | 0;
  state[4] = (state[4]! + e) | 0;
  state[5] = (state[5]! + f) | 0;
  state[6] = (state[6]! + g) | 0;
  state[7] = (state[7]! + h) | 0;
}

/** Start a digest: push chunks as they arrive, then ask for the digest once. */
export function sha256Fold(): Sha256Fold {
  const state = Int32Array.from(INITIAL);
  // the bytes of a block not yet full, carried to the next chunk
  const block = new Uint8Array(64);
  let filled = 0;
  let total = 0;
  let finished = false;

  const bytes = (chunk: Uint8Array): void => {
    if (finished) throw new TypeError('sha256Fold: this digest is already finished; start a new fold for more bytes.');
    const n = chunk.length;
    total += n;
    let i = 0;
    if (filled > 0) {
      i = Math.min(64 - filled, n);
      block.set(chunk.subarray(0, i), filled);
      filled += i;
      if (filled < 64) return;
      compress(state, block, 0);
      filled = 0;
    }
    for (; i + 64 <= n; i += 64) compress(state, chunk, i);
    if (i < n) {
      block.set(chunk.subarray(i), 0);
      filled = n - i;
    }
  };

  const digest = (): Uint8Array => {
    if (finished) throw new TypeError('sha256Fold: the digest was already given; start a new fold to digest again.');
    const tail = finalBlocks(block, filled, total);
    for (let at = 0; at < tail.length; at += 64) compress(state, tail, at);
    finished = true;
    const out = new Uint8Array(32);
    for (let i = 0; i < 8; i++) {
      const word = state[i]!;
      out[i * 4] = word >>> 24;
      out[i * 4 + 1] = word >>> 16;
      out[i * 4 + 2] = word >>> 8;
      out[i * 4 + 3] = word;
    }
    return out;
  };

  return { bytes, digest };
}

/** SHA-256 of a whole message — the fold, run to the end. */
export function sha256(message: Uint8Array): Uint8Array {
  const fold = sha256Fold();
  fold.bytes(message);
  return fold.digest();
}
