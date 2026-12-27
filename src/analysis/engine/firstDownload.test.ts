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
  // the files that the page can get to, by these kinds of import. A bundler also writes files that nothing asks for.
  const reached = (kinds: readonly string[]): Set<string> => {
    const files = new Set<string>();
    const follow = (file: string): void => {
      if (files.has(file)) return;
      files.add(file);
      for (const { path, kind, external } of outputs[file]!.imports) if (kinds.includes(kind) && external !== true) follow(path);
    };
    follow(Object.keys(outputs).find((file) => outputs[file]!.entryPoint === '<stdin>')!);
    return files;
  };
  const first = reached(['import-statement']);
  const all = reached(['import-statement', 'dynamic-import']);
  const foundIn = (files: readonly string[]): string[] => {
    const used = files.flatMap((file) => Object.entries(outputs[file]!.inputs).filter(([, { bytesInOutput }]) => bytesInOutput > 0).map(([source]) => source));
    const asks = (source: string): boolean => !ENGINE.test(source) && inputs[source]!.imports.some(({ path, kind }) => kind === 'import-statement' && (ENGINE.test(path) || path === DOOR));
    return [...new Set([...used.flatMap((source) => ENGINE.exec(source)?.[1] ?? []), ...used.filter(asks)])].sort();
  };
  return { first: foundIn([...first]), later: foundIn([...all].filter((file) => !first.has(file))) };
}

it('a dashboard, its assistant, a saved session and the plain functions beside them never load it', async () => {
  expect(await engineIn(`
    export { buildDashboard, buildDashboardAsync, vizAsTools } from './src/agent/index.ts';
    export { openOrderedHistory, restoreOrderedHistory } from './src/session/index.ts';
    export { validateDashboardDef } from './src/def/index.ts';
    export { layered, networkMap, placesOnMap } from './src/analysis/index.ts';
  `)).toEqual({ first: [], later: [] });
});

it('a page that brings the calculations of the library along by name loads it with the first one', async () => {
  expect(await engineIn(`
    import { correlation, formula } from './src/calculations/index.ts';
    import { buildDashboard } from './src/def/index.ts';
    export const open = (def) => buildDashboard(def, { analyses: [correlation, formula] });
  `)).toEqual({ first: [], later: ['footprintjs', 'foottrace'] });
});

const ANALYSIS = { door: './src/analysis/index.ts', file: 'src/analysis/readyMade.ts' } as const;
const BUILD = { door: './src/calculations/index.ts', file: 'src/calculations/build.ts' } as const;
const source = { id: 'src', version: '1' };
const RANK = {
  schema: { source, table: 't', grain: 'one row', columns: [
    { name: 'id', type: 'string', role: 'identifier', meaning: 'the row' },
    { name: 'x', type: 'number', role: 'measure', meaning: 'a number' },
  ] },
  plan: { kind: 'rank', version: 1, ops: 1, source, selectionRef: 's', keys: ['id'], metric: 'x', direction: 'desc', limit: 1, missing: 'exclude', ties: 'keys-ascending' },
  operationId: 'o', resultRef: 'r',
};

/** Every function that makes a calculation: its door, the file that hands the engine over for it, and what an app writes to make one. The chart of `defineAnalysis` is the app's own. */
const MADE: Readonly<Record<string, { readonly door: string; readonly file: string; readonly made?: string }>> = {
  bringOverAnalysis: { ...ANALYSIS, made: 'bringOverAnalysis()' },
  buildBuiltinAnalysis: { ...BUILD, made: "buildBuiltinAnalysis({ builtin: 'correlation', x: 'x', y: 'y' })" },
  clusteringAnalysis: { ...ANALYSIS, made: "clusteringAnalysis({ column: 'x', k: 2 })" },
  correlationAnalysis: { ...ANALYSIS, made: "correlationAnalysis({ x: 'x', y: 'y' })" },
  defineAnalysis: ANALYSIS,
  formulaAnalysis: { ...ANALYSIS, made: "formulaAnalysis({ expression: 'x * 2', name: 'z' })" },
  groupByAnalysis: { ...ANALYSIS, made: "groupByAnalysis({ by: 'x', measure: 'y' })" },
  layoutAnalysis: { ...ANALYSIS, made: 'layoutAnalysis()' },
  rankAnalysis: { ...ANALYSIS, made: `rankAnalysis(${JSON.stringify(RANK)})` },
  regressionAnalysis: { ...ANALYSIS, made: "regressionAnalysis({ x: 'x', y: 'y' })" },
};

it('the list above holds every one of them', async () => {
  const doors = { ...(await import('../index.js')), ...(await import('../../calculations/index.js')) };
  expect(Object.keys(doors).filter((name) => /^(?!validate).+Analysis$/.test(name)).sort()).toEqual(Object.keys(MADE));
});

it.each(Object.entries(MADE))('%s, called by the app itself, brings it along', async (name, { door, file }) => {
  expect((await engineIn(`export { ${name} } from '${door}';`)).first).toEqual(['footprintjs', 'foottrace', DOOR, file]);
});

it.each(Object.entries(MADE).filter(([, { made }]) => made !== undefined))('a page bundled with %s alone has the chart of it at once', async (name, { door, made }) => {
  const { outputFiles } = await build({ ...PAGE, splitting: false, platform: 'node',
    stdin: { ...FROM, contents: `import { ${name} } from '${door}'; export const first = ${made}.def.build().root.id;` } });
  const page: { first: unknown } = await import(/* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(outputFiles[0]!.contents).toString('base64')}`);
  expect(page.first).toEqual(expect.any(String));
});
