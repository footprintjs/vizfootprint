// @vitest-environment node
/**
 * Drawn on a server (no `document` in this file's environment), a workspace and a chart board print no "useLayoutEffect
 * does nothing on the server" line. (A story stage follows a reader's scroll and is drawn in a browser only.)
 */
import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { useDashboardCharts } from './dashboardCharts/index.js';
import { DashboardWorkspace } from './workspace/DashboardWorkspace.js';

const SRC = fileURLToPath(new URL('.', import.meta.url));

function Board() {
  const board = useDashboardCharts({ view: 'local', recipes: [], current: () => undefined });
  return <p>{board.cells.length} charts</p>;
}

const DRAWN: Readonly<Record<string, readonly [element: ReactElement, says: string]>> = {
  workspace: [
    <DashboardWorkspace scope="viewer" activeId="one" sheets={[{ id: 'one', label: 'First' }]} onActivate={() => undefined} openSheet={() => new Promise<never>(() => undefined)} renderDashboard={() => null} />,
    'Opening dashboard…',
  ],
  'chart board': [<Board />, '0 charts'],
};

afterEach(() => vi.restoreAllMocks());

it.each(Object.keys(DRAWN))('a %s drawn on a server prints no warning', (name) => {
  const warned = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  expect(typeof document).toBe('undefined');
  const [element, says] = DRAWN[name]!;
  expect(renderToStaticMarkup(element)).toContain(says);
  expect(warned.mock.calls).toEqual([]);
});

it('every layout effect of the package goes through the one owner', () => {
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((name) => /\.tsx?$/.test(name) && !/\.test\./.test(name));
  expect(files.length).toBeGreaterThan(50);
  expect(files.filter((name) => /\buseLayoutEffect\b/.test(readFileSync(path.join(SRC, name), 'utf8')))).toEqual(['useIsomorphicLayoutEffect.ts']);
});
