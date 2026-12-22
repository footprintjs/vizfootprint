import { expect, it } from 'vitest';
import { build } from 'esbuild';
import { installCode } from '../../scripts/release/unified/artifacts.mjs';

it('keeps declaration documentation, source-like strings and prebuilt lazy chunks intact', () => {
  for (const [file, text] of [
    ['dist/index.d.ts', '/** Keep these editor tips. */\nexport declare function read(): void;'],
    ['ui/dist/bar.js', 'export const more = () => import("./scheduler.js");'],
    ['studio/dist/report.js', 'export const example = "//# sourceMappingURL=literal";'],
    ['ui/dist/table.js', 'export const example = `a\n//# sourceMappingURL=literal.map`;'],
    ['ui/dist/screen.cjs', 'module.exports = { x: 5 };'],
  ]) {
    for (const end of ['\n', '\r\n']) {
      const body = text + end;
      expect(installCode(file, body + '//# sourceMappingURL=index.js.map' + end)).toBe(body);
      expect(installCode(file, body)).toBe(body);
    }
  }
});

it.each(['@__PURE__', '#__PURE__'])('preserves %s for the consumer tree shaker', async marker => {
  const source = `export const unused = /* ${marker} */ new Set(["not drawn"]); export const kept = 42;\n`;
  const published = installCode('dist/encoding/types.js', source + '//# sourceMappingURL=types.js.map');
  expect(published).toBe(source);
  const result = await build({
    stdin: { contents: published.replace('export const unused', 'const unused') },
    bundle: true, format: 'esm', minify: true, write: false,
  });
  expect(result.outputFiles[0].text).toContain('42');
  expect(result.outputFiles[0].text).not.toContain('not drawn');
});

it.each(['@vite-ignore', 'webpackIgnore: true'])('keeps %s inside a dynamic import and drops the notes around it', hint => {
  const source = `// Repository note\nexport const load = name => import(/* ${hint} */ name);\n`;
  const packed = installCode('dist/data/load.js', source);
  expect(packed.replace(/\s+/g, ' ')).toContain(`import( /* ${hint} */ name )`);
  expect(packed).not.toContain('Repository note');
});

it('removes implementation commentary while preserving lazy module boundaries, names and legal comments', () => {
  const text = [
    '/*! License */', '// Repository note',
    'export async function startWorker() { return import("./worker.js"); }',
    '//# sourceMappingURL=worker.js.map',
  ].join('\n');
  const packed = installCode('dist/engine.js', text);
  expect(packed).toContain('/*! License */');
  expect(packed).toContain('async function startWorker()');
  expect(packed).toContain('import("./worker.js")');
  expect(packed).not.toMatch(/sourceMappingURL|Repository note/);
});
