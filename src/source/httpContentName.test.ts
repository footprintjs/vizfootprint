/**
 * case                                      | today                   | after
 * ETag, then Last-Modified                   | server validator        | same validator
 * unvalidated table                         | hash: + 8 hex           | data SHA-256 of received bytes
 * retained and streamed text/byte resources | 32-bit body check       | same resource SHA-256 for either path
 * text bytes with/without a UTF-8 BOM        | same decoded text check | distinct names, same decoded content
 * replay with a 3.x stamp on either side     | equal or different      | not judged, stamp remains readable
 * comparable sibling in the same commit     | judged independently    | same result
 */
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import * as names from '../name/index.js';
import { httpSource } from './http.js';
import { resourceHash } from './resource.js';
import { inlineResource } from './inline.js';

const payload = new TextEncoder().encode('name\ncafé😀\n');
const bom = Uint8Array.of(0xef, 0xbb, 0xbf, ...payload);
const at = 'https://test.invalid/body';
const version = (kind: string, body: Uint8Array) => kind + '-sha256:' +
  createHash('sha256').update('vizfootprint:' + kind + '\0').update(body).digest('hex');

function server(bytes: Uint8Array, stream: boolean, headers: Record<string, string> = {}) {
  return httpSource({ fetch: async () => {
    if (!stream) return { status: 200, ok: true, headers: new Headers(headers), body: null,
      text: async () => new TextDecoder().decode(bytes), arrayBuffer: async () => Uint8Array.from(bytes).buffer } as Response;
    // Byte-sized chunks split both the BOM and each multibyte character.
    return new Response(new ReadableStream<Uint8Array>({ start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    } }), { headers });
  } });
}

describe('HTTP content names', () => {
  for (const stream of [true, false]) {
    it.each([payload, bom].map(bytes => [bytes] as const))('names the received table bytes, including a BOM, stream=' + stream, async bytes => {
      const handle = await server(bytes, stream).open({ via: 'http', at, format: 'csv' }, { table: 't' });
      const expected = version('data', bytes);
      expect(await handle.snapshot({ sinceVersion: 'hash:00000000' })).toMatchObject({ version: expected, rows: [{ name: 'café😀' }] });
      expect(await handle.snapshot({ sinceVersion: expected })).toEqual({ unchanged: true, version: expected });
    });
    for (const format of ['text', 'bytes'] as const) {
      it('names the same received bytes for snapshot and both fold residencies: ' + format + ', stream=' + stream, async () => {
        const resource = await server(bom, stream).openResource!({ via: 'http', at, format }, { resource: 'doc' });
        const expected = version('resource', bom);
        expect(await resource.snapshot()).toMatchObject({ version: expected, body: format === 'text' ? new TextDecoder().decode(payload) : bom });
        for (const position of ['incremental', 'whole'] as const) {
          const fold = { name: 'size', at: position, start: () => 0, take: (n: number, chunk: Uint8Array) => n + chunk.length, finish: (n: number) => n };
          const result = await resource.fold!([fold]);
          expect(result).toMatchObject({ version: expected, answers: { size: bom.length }, residency: position === 'whole' ? 'retained' : 'streamed' });
          expect('landed' in result).toBe(position === 'whole');
        }
      });
    }
  }
  it('refuses a bodyless 304 for a 3.x fallback on both doors', async () => {
    const adapter = httpSource({ fetch: async () => new Response(null, { status: 304 }) });
    const table = await adapter.open({ via: 'http', at, format: 'csv' }, { table: 't' });
    const resource = await adapter.openResource!({ via: 'http', at, format: 'text' }, { resource: 'doc' });
    for (const handle of [table, resource]) {
      await expect(handle.snapshot({ sinceVersion: 'hash:00000000' })).rejects.toThrow('comparison not judged');
    }
  });
  it('retains distinct names for different received bytes that decode to the same text', async () => {
    for (const byte of [0xff, 0xfe]) {
      const bytes = Uint8Array.of(byte);
      const handle = await server(bytes, true).openResource!({ via: 'http', at, format: 'text' }, { resource: 'doc' });
      expect(await handle.snapshot()).toMatchObject({ body: '�', version: version('resource', bytes) });
    }
  });
  it('names a resource body as text or bytes through both HTTP and inline carriers', () => {
    expect(resourceHash({ format: 'text', body: 'é' })).toBe(version('resource', Uint8Array.of(195, 169)));
    expect(resourceHash({ format: 'bytes', body: payload })).toBe(version('resource', payload));
    expect(inlineResource({ via: 'inline', format: 'text', at: 'abc' })).toMatchObject({ version: version('resource', new TextEncoder().encode('abc')) });
  });
  it.each([
    [{ etag: '"hash:00000001"', 'last-modified': 'yesterday' }, 'etag:"hash:00000001"'],
    [{ 'last-modified': 'yesterday' }, 'last-modified:yesterday'],
  ] as const)('prefers the validator on tables and streamed resources', async (headers, expected) => {
    const streaming = vi.spyOn(names, 'contentNameFold');
    const whole = vi.spyOn(names, 'contentNameOfBytes');
    try {
      for (const stream of [true, false]) {
        const adapter = server(payload, stream, headers);
        expect(await (await adapter.open({ via: 'http', at, format: 'csv' }, { table: 't' })).snapshot()).toMatchObject({ version: expected });
        const resource = await adapter.openResource!({ via: 'http', at, format: 'text' }, { resource: 'doc' });
        expect(await resource.snapshot()).toMatchObject({ version: expected });
        const first = { name: 'first', at: 'head' as const, headBytes: 1, start: () => 0, take: () => 1, finish: () => 1 };
        expect(await resource.fold!([first])).toMatchObject({ version: expected });
      }
      expect(streaming).not.toHaveBeenCalled();
      expect(whole).not.toHaveBeenCalled();
    } finally {
      streaming.mockRestore();
      whole.mockRestore();
    }
  });
});
