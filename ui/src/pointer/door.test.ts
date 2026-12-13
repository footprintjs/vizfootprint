/**
 * The folder's one door, and the laziness it exists for.
 *
 * | case                           | answer                                                                      |
 * |--------------------------------|-----------------------------------------------------------------------------|
 * | a dynamic `import()` of the door | resolves, with exactly the public names below                               |
 * | the root barrel                | exports none of them                                                        |
 * | who imports the folder         | nobody outside it, by any form (`../layers.test.ts`, rule 5)                 |
 * | the package door               | `vizfootprint-ui/pointer`, built from `src/pointer/index.ts` into `dist/pointer.js` |
 *
 * That the main entry's BUILT file carries none of it is checked where the
 * bundles are built, in `../../packaging.test.mjs`.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const UI = path.dirname(path.dirname(HERE));

const NAMES = ['LANDS_ON', 'LINGER_MS', 'NO_PLACEMENT_REASONS', 'SAME_PLACE', 'SCREEN_FOCUS_LIMIT', 'SPEEDS', 'TIMES', 'animate', 'attachHighcharts', 'attachVisx', 'createPointer', 'createVizChartActions', 'createVizDashboardAssistant', 'createVizScreenContext', 'createVizScreenTools', 'cssString', 'domStage', 'easeCubicInOut', 'measuredInstructions', 'onScreen', 'placementOf', 'planScreenPoint', 'screenFindingInstructions', 'screenFindingTool', 'screenLeaders', 'visualAnswerInstructions', 'vizScreenInstructions', 'vizScreenToolsMenu', 'whereOnPage'];

describe('the door', () => {
  it('loads through a dynamic import, with exactly its public names', async () => {
    const door = await import('./index.js');
    expect(Object.keys(door).sort()).toEqual(NAMES);
  });

  it('the root barrel exports none of them', async () => {
    const root = await import('../index.js');
    expect(NAMES.filter((name) => name in root)).toEqual([]);
  });

  it('is the package door vizfootprint-ui/pointer, built into its own file', () => {
    const pkg = JSON.parse(readFileSync(path.join(UI, 'package.json'), 'utf8')) as { exports: Record<string, unknown> };
    expect(pkg.exports['./pointer']).toEqual({ types: './types/pointer/index.d.ts', import: './dist/pointer.js', default: './dist/pointer.js' });
    expect(readFileSync(path.join(UI, 'build.mjs'), 'utf8')).toMatch(/entryPoints: \['src\/pointer\/index\.ts'\],\s*format: 'esm',\s*outfile: 'dist\/pointer\.js'/);
  });
});
