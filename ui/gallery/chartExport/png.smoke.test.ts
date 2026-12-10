// @vitest-environment node
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import type * as Fixture from './png.fixture.js';

declare const chart: typeof Fixture;
const chrome = process.env['VZF_CHROME'];

it.skipIf(chrome !== undefined && !existsSync(chrome))('reopens PNG pixels, visible disclosures and provenance at the requested scale', async () => {
  const bundle = await build({ entryPoints: [fileURLToPath(new URL('./png.fixture.ts', import.meta.url))],
    bundle: true, write: false, globalName: 'chart', define: { 'process.env.NODE_ENV': '"production"' } });
  const browser = await chromium.launch({ executablePath: chrome });
  try {
    const host = await browser.newPage();
    const network: string[] = [];
    host.on('request', req => { if (/^https?:/.test(req.url())) network.push(req.url()); });
    await host.setContent('<style>.vzf-scatter{width:420.25px;height:240px}.vzf-scatter circle { fill: rgb(7, 82, 109); r: 7px }</style><main></main>');
    await host.addScriptTag({ content: bundle.outputFiles[0]!.text });
    const saved = await host.evaluate(async () => {
      const live = await chart.mount();
      try {
        const cases = [];
        for (const [scale, caption] of [[1, true], [2, true], [1, false], [2, false]] as const) {
          const file = await live.png(scale, caption);
          const bytes = [...new Uint8Array(await file.arrayBuffer())];
          cases.push({ svg: live.svg(caption), scale, caption, bytes });
        }
        return { cases, warnings: live.warnings, version: live.version, revision: live.revision, commit: live.commit };
      } finally { live.dispose(); }
    });
    const savedPage = await browser.newPage();
    savedPage.on('request', req => { if (/^https?:/.test(req.url())) network.push(req.url()); });
    await savedPage.addScriptTag({ content: bundle.outputFiles[0]!.text });
    for (const item of saved.cases) {
      const result = await savedPage.evaluate(async ({ bytes, svg, scale }) => {
        const source = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
        const width = Math.round(Number(source.getAttribute('width')) * scale), height = Math.round(Number(source.getAttribute('height')) * scale);
        source.setAttribute('width', String(width));
        source.setAttribute('height', String(height));
        const plotHeight = Number(source.querySelector('svg')!.getAttribute('height')) * scale;
        async function pixels(blob: Blob) {
          const image = new Image(), url = URL.createObjectURL(blob);
          try {
            image.src = url; await image.decode();
            const canvas = document.createElement('canvas');
            canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
            const ctx = canvas.getContext('2d')!; ctx.drawImage(image, 0, 0);
            return { width: canvas.width, height: canvas.height, data: ctx.getImageData(0, 0, canvas.width, canvas.height).data };
          } finally { URL.revokeObjectURL(url); }
        }
        const pngBytes = Uint8Array.from(bytes);
        const actual = await pixels(new Blob([pngBytes], { type: 'image/png' }));
        const reference = await pixels(new Blob([new XMLSerializer().serializeToString(source)], { type: 'image/svg+xml' }));
        let ink = 0, matches = true, pointPixels = 0;
        for (let i = 0; i < actual.data.length; i += 4) {
          if (actual.data[i + 3] && i >= width * plotHeight * 4) ink++;
          if (actual.data[i] === 7 && actual.data[i + 1] === 82 && actual.data[i + 2] === 109) pointPixels++;
          for (let c = 0; c < 4; c++) if (actual.data[i + c] !== reference.data[i + c]) matches = false;
        }
        return { actual: [actual.width, actual.height], expected: [width, height], matches, ink, pointPixels,
          marks: source.querySelectorAll('circle > title').length,
          footer: [...source.children].filter(n => n.localName === 'text').map(n => n.textContent).join(''),
          record: chart.readViewExport(pngBytes) };
      }, item);
      expect(result.actual).toEqual(result.expected);
      expect(result.matches).toBe(true);
      expect(result.ink).toBeGreaterThan(0);
      expect(result.pointPixels).toBeGreaterThan(0);
      expect(result.footer.includes('Host provenance')).toBe(item.caption);
      expect(result.marks).toBe(2);
      expect(saved.warnings).toHaveLength(2);
      expect(saved.warnings.join(' ')).toContain('1 row draws nothing: 1 has no value to draw');
      for (const warning of saved.warnings) expect(result.footer).toContain(warning);
      expect(result.record).toMatchObject({ scale: item.scale, provenanceSource: 'host', viewId: 'plot',
        commit: saved.commit, revision: saved.revision, sources: { points: saved.version }, warnings: [...saved.warnings, 'Limite 🟡 — données'] });
    }
    // The four original files decoded and returned the matching record above.
    const duplicateHeader = savedPage.evaluate((bytes) => {
      const duplicate = Uint8Array.from([...bytes.slice(0, 33), ...bytes.slice(8, 33), ...bytes.slice(33)]);
      return chart.readViewExport(duplicate);
    }, saved.cases[0]!.bytes);
    await expect(duplicateHeader).rejects.toThrow('Duplicate PNG header');
    const damagedRecord = savedPage.evaluate((bytes) => {
      const damaged = Uint8Array.from(bytes);
      // The writer places its text chunk just before the 12-byte IEND. Flip only the last CRC byte.
      damaged[damaged.length - 13] = damaged[damaged.length - 13]! ^ 1;
      return chart.readViewExport(damaged);
    }, saved.cases[0]!.bytes);
    await expect(damagedRecord).rejects.toThrow('Invalid PNG checksum');
    const held = await host.evaluate(async () => {
      const live = await chart.mount();
      const original = HTMLCanvasElement.prototype.toBlob;
      let started!: () => void, deliver!: () => void;
      const ready = new Promise<void>(resolve => { started = resolve; });
      HTMLCanvasElement.prototype.toBlob = function(callback, type) {
        original.call(this, blob => { deliver = () => callback(blob); started(); }, type);
      };
      try {
        const pending = live.png(1, false);
        await ready;
        live.update();
        deliver();
        try { await pending; return 'file returned'; } catch (error) { return (error as Error).message; }
      } finally { HTMLCanvasElement.prototype.toBlob = original; live.dispose(); }
    });
    expect(held).toContain('no current matching chart paint');
    expect(network).toEqual([]);
  } finally { await browser.close(); }
});
