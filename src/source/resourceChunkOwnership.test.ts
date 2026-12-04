/** A transport may reuse storage after each pull. The bytes delivered, folded and named must agree. */
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { httpSource } from './http.js';

const expected = Uint8Array.of(7, 8);
const nameOf = (bytes: Uint8Array) => 'resource-sha256:' + createHash('sha256').update('vizfootprint:resource\0').update(bytes).digest('hex');

function adapter(reuse: boolean, validator: boolean) {
  return httpSource({ fetch: async () => {
    // A nonzero offset and sentinel bytes distinguish the received slice from its backing buffer.
    const slot = Buffer.from([200, 0, 201]).subarray(1, 2);
    let index = 0;
    return new Response(new ReadableStream<Uint8Array>({ pull(controller) {
      if (index === expected.length) { controller.close(); return; }
      const bytes = reuse ? slot : new Uint8Array(1);
      bytes[0] = expected[index++]!;
      controller.enqueue(bytes);
    } }, { highWaterMark: 0 }), { headers: validator ? { etag: '"saved"' } : {} });
  } });
}

for (const reuse of [true, false]) {
  for (const validator of [false, true]) {
    it('retains the bytes received by snapshot, reused=' + reuse + ', validator=' + validator, async () => {
      const handle = await adapter(reuse, validator).openResource!({ via: 'http', format: 'bytes', at: 'https://test.invalid/bytes' }, { resource: 'item' });
      const snap = await handle.snapshot();
      expect(snap.body).toEqual(expected);
      expect(snap.version).toBe(validator ? 'etag:"saved"' : nameOf(snap.body as Uint8Array));
    });

    for (const position of ['whole', 'head'] as const) {
      it('delivers the two actual bytes through a ' + position + ' fold, reused=' + reuse + ', validator=' + validator, async () => {
        const handle = await adapter(reuse, validator).openResource!({ via: 'http', format: 'bytes', at: 'https://test.invalid/bytes' }, { resource: 'item' });
        const fold = { name: 'observed', start: (): Uint8Array[] => [],
          take: (chunks: Uint8Array[], chunk: Uint8Array) => [...chunks, chunk],
          finish: (chunks: Uint8Array[]) => chunks.flatMap(chunk => Array.from(chunk)) };
        const result = await handle.fold!([position === 'whole' ? { ...fold, at: position } : { ...fold, at: position, headBytes: 2 }]);
        expect(result.answers.observed).toEqual([7, 8]);
        expect(result.version).toBe(validator ? 'etag:"saved"' : nameOf(expected));
        if (position === 'whole') {
          expect(result.residency).toBe('retained');
          expect(result.landed?.body).toEqual(expected);
        } else {
          expect(result.residency).toBe('streamed');
          expect(result).not.toHaveProperty('landed');
        }
      });
    }
  }
}
