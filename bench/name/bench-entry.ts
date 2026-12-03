/**
 * NAME BENCH — what the strong content name costs, beside the 32-bit check it
 * replaces, on the same input.
 *
 * TWO SHAPES of content per size: a TEXT (`contentNameOfText` encodes it to
 * UTF-8 as it hashes; `fnv1a` reads UTF-16 units) and BYTES
 * (`contentNameOfBytes` and `fnv1aBytes` both read them as they are). THREE SIZES: 1 KB, 100 KB, 10 MB.
 * The text is ASCII JSON with one two-byte and one three-byte character in
 * every 64, so the encoder's multi-byte arms run too.
 *
 * Every number is the wall time of ONE call over the whole content,
 * `performance.now()` around it, warm-ups discarded, median and max over the
 * repetitions.
 *
 * THE CONTROL COMES FIRST: before a size is timed, both doors must equal the
 * SHA-256 node:crypto computes over the same bytes (the kind's prefix, U+0000,
 * the content). A fast wrong answer is not a measurement.
 */
import { createHash } from 'node:crypto';
import { contentNameOfBytes, contentNameOfText } from '../../src/name/index.js';
import { fnv1a, fnv1aBytes } from '../../src/source/hash.js';

const SIZES = [
  { label: '1 KB', bytes: 1024, reps: 2000 },
  { label: '100 KB', bytes: 100 * 1024, reps: 200 },
  { label: '10 MB', bytes: 10 * 1024 * 1024, reps: 9 },
] as const;

const UNIT = '{"k":12,"label":"abécd€","values":[2,3,5,7],"ok":true},';

/** A text of about `bytes` UTF-8 bytes. */
const textOf = (bytes: number): string => {
  const unitBytes = new TextEncoder().encode(UNIT).length;
  return UNIT.repeat(Math.ceil(bytes / unitBytes));
};

const median = (xs: readonly number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;

function time(fn: () => unknown, reps: number): { median: number; max: number; n: number } {
  const warm = Math.max(3, Math.floor(reps / 10));
  for (let i = 0; i < warm; i++) fn();
  const samples: number[] = [];
  for (let i = 0; i < reps; i++) {
    const t = performance.now();
    fn();
    samples.push(performance.now() - t);
  }
  return { median: median(samples), max: Math.max(...samples), n: reps };
}

const reference = (bytes: Uint8Array): string => `data-sha256:${createHash('sha256').update('vizfootprint:data\u0000').update(bytes).digest('hex')}`;

const measures: unknown[] = [];
for (const size of SIZES) {
  const text = textOf(size.bytes);
  const bytes = new TextEncoder().encode(text);
  if (contentNameOfText('data', text) !== reference(bytes) || contentNameOfBytes('data', bytes) !== reference(bytes)) {
    throw new Error(`control failed at ${size.label}: a content door is not the SHA-256 of the kind and the content`);
  }
  measures.push(
    { size: size.label, utf8Bytes: bytes.length, shape: 'text', arm: 'contentNameOf…', ...time(() => contentNameOfText('data', text), size.reps) },
    { size: size.label, utf8Bytes: bytes.length, shape: 'text', arm: 'fnv1a (today)', ...time(() => fnv1a(text), size.reps) },
    { size: size.label, utf8Bytes: bytes.length, shape: 'bytes', arm: 'contentNameOf…', ...time(() => contentNameOfBytes('data', bytes), size.reps) },
    { size: size.label, utf8Bytes: bytes.length, shape: 'bytes', arm: 'fnv1aBytes (today)', ...time(() => fnv1aBytes(bytes), size.reps) },
  );
}

process.stdout.write(JSON.stringify({ node: process.version, platform: `${process.platform} ${process.arch}`, measures }));
