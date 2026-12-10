// @vitest-environment jsdom
import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { exportView, readViewExport, scatterRenderer } from '../../index.js';
import { mountedChart, scatterState } from '../stock.coverage.helpers.js';
import { image } from './png.coverage.helpers.js';

const encoded = new NodeBlob([image], { type: 'image/png' });
const decode = vi.fn<() => Promise<void>>(), revoke = vi.fn(), drawImage = vi.fn();
let chart: ReturnType<typeof mountedChart>, png: () => Promise<Blob>;
const state = scatterState([{ x: 1, y: 2 }, { x: 6, y: 3 }]);

beforeEach(async () => {
  const session = buildDashboard({ data: { points: { rows: state.rows } }, actors: { plot: { actor: 'user' } } }).createSession();
  chart = mountedChart(scatterRenderer);
  const paint = chart.view.updateForExport({ state, provenance: { viewId: 'plot', revision: session.revision, overview: await session.overview() } });
  png = () => exportView(chart.view, { format: 'png', paint, scale: 2 });
  vi.stubGlobal('Blob', NodeBlob);
  vi.stubGlobal('Image', class { decode = decode; });
  vi.stubGlobal('URL', class { static createObjectURL = () => 'blob:test'; static revokeObjectURL = revoke; });
  decode.mockReset().mockResolvedValue();
  drawImage.mockClear(); revoke.mockClear();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(callback => callback(encoded as Blob));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); chart.dispose(); });

it('returns the record of this paint and releases the temporary URL', async () => {
  const file = await png();
  expect(readViewExport(new Uint8Array(await file.arrayBuffer()))).toMatchObject({ scale: 2, provenanceSource: 'host', viewId: 'plot' });
  expect(drawImage).toHaveBeenCalledOnce();
  expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:test');
});

it('refuses replacement during decode and preserves the decode error when decoding fails', async () => {
  const original = new Error('decode unavailable');
  decode.mockRejectedValueOnce(original);
  await expect(png()).rejects.toBe(original);
  decode.mockImplementationOnce(async () => { chart.view.update(state); });
  await expect(png()).rejects.toThrow('matching chart paint');
  expect(drawImage).not.toHaveBeenCalled();
  expect(revoke).toHaveBeenCalledTimes(2);
});

it('withholds a file when the mount changes during URL cleanup', async () => {
  revoke.mockImplementationOnce(() => chart.element.setAttribute('data-frame', 'replaced'));
  await expect(png()).rejects.toThrow('changed');
  expect(drawImage).toHaveBeenCalledOnce();
});

it('rejects a queued encoding after unmount even if the native encoder returns valid bytes', async () => {
  let release!: BlobCallback;
  let started!: () => void;
  const encoding = new Promise<void>(resolve => { started = resolve; });
  vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation(callback => { release = callback; started(); });
  const requested = png();
  await encoding;
  chart.view.unmount();
  release(encoded as Blob);
  await expect(requested).rejects.toThrow('matching chart paint');
  expect(revoke).toHaveBeenCalledOnce();
});

it('reports an unavailable context and a failed PNG encoder without retaining URLs', async () => {
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValueOnce(null);
  await expect(png()).rejects.toThrow('2D canvas');
  vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementationOnce(callback => callback(null));
  await expect(png()).rejects.toThrow('encode PNG');
  expect(revoke).toHaveBeenCalledTimes(2);
});
