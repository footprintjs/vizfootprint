/**
 * A PAGE THAT CALCULATES NOTHING DOES NOT DOWNLOAD THE ENGINE. A bundler decides that, so a bundler is asked: this
 * reads esbuild's own report of what it put where. One `import … from 'footprintjs'` in a file of the core is enough
 * to break it, and the failure names that file. No sizes here: they move with every feature.
 */
import { fileURLToPath } from 'node:url';
import { build, type BuildOptions } from 'esbuild';
import { expect, it } from 'vitest';

const ENGINE = /(?:^|\/)node_modules\/(footprintjs|foottrace)\//;
const DOOR = 'src/analysis/engine/parts.ts';
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const FROM = { resolveDir: ROOT, loader: 'ts' } as const;
const PAGE = {
  absWorkingDir: ROOT, bundle: true, splitting: true, format: 'esm', platform: 'browser', outdir: 'page', write: false,
  logLevel: 'silent', external: ['@duckdb/*', '@uwdata/*', 'node:*'],
} as const satisfies BuildOptions;

/** The two packages in what the page loads first, with each file that asks for them, and the two in what it may load later. */
async function engineIn(page: string): Promise<{ readonly first: readonly string[]; readonly later: readonly string[] }> {
  const { metafile: { inputs, outputs } } = await build({ ...PAGE, stdin: { ...FROM, contents: page }, metafile: true });
  const first = new Set<string>();
  const follow = (file: string): void => {
    if (first.has(file)) return;
    first.add(file);
    for (const { path, kind, external } of outputs[file]!.imports) if (kind === 'import-statement' && external !== true) follow(path);
  };
  follow(Object.keys(outputs).find((file) => outputs[file]!.entryPoint === '<stdin>')!);
  const foundIn = (files: readonly string[]): string[] => {
    const used = files.flatMap((file) => Object.entries(outputs[file]!.inputs).filter(([, { bytesInOutput }]) => bytesInOutput > 0).map(([source]) => source));
    const asks = (source: string): boolean => !ENGINE.test(source) && inputs[source]!.imports.some(({ path, kind }) => kind === 'import-statement' && (ENGINE.test(path) || path === DOOR));
    return [...new Set([...used.flatMap((source) => ENGINE.exec(source)?.[1] ?? []), ...used.filter(asks)])].sort();
  };
  return { first: foundIn([...first]), later: foundIn(Object.keys(outputs).filter((file) => !first.has(file))) };
}

it('a dashboard, its assistant, a saved session and the plain functions beside them load it later', async () => {
  expect(await engineIn(`
    export { buildDashboard, buildDashboardAsync, vizAsTools } from './src/agent/index.ts';
    export { openOrderedHistory, restoreOrderedHistory } from './src/session/index.ts';
    export { validateDashboardDef } from './src/def/index.ts';
    export { defineAnalysis, layered, networkMap, placesOnMap } from './src/analysis/index.ts';
  `)).toEqual({ first: [], later: ['footprintjs', 'foottrace'] });
});

const MADE = [
  ['correlationAnalysis', './src/analysis/index.ts', 'src/analysis/readyMade.ts', "{ x: 'x', y: 'y' }"],
  ['buildBuiltinAnalysis', './src/def/index.ts', 'src/def/builtin/readyMade.ts', "{ builtin: 'correlation', x: 'x', y: 'y' }"],
] as const;

it.each(MADE)('%s, made by the app itself, brings it along', async (name, door, asks) => {
  expect((await engineIn(`export { ${name} } from '${door}';`)).first).toEqual(['footprintjs', 'foottrace', DOOR, asks]);
});

it.each(MADE)('a page bundled with %s has the chart of it at once', async (name, door, _asks, options) => {
  const { outputFiles } = await build({ ...PAGE, splitting: false, platform: 'node',
    stdin: { ...FROM, contents: `import { ${name} } from '${door}'; export const first = ${name}(${options}).def.build().root.id;` } });
  const page: { first: unknown } = await import(/* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(outputFiles[0]!.contents).toString('base64')}`);
  expect(page.first).toBe('load');
});
