// @vitest-environment jsdom
/**
 * AN AGENT ASKS WHAT LED TO A NODE, AND THE ARROW GOES TO THAT NODE, END TO END: a real session, the real network
 * chart, the page's own places. A walk is recorded on the view of the edges, and the chart takes it with alt and a
 * press on a node, so the oracle is a person: the same alt-press, made where the arrow pressed, lands the same record.
 *
 * | the walk                        | where the arrow presses      | the words beside it                       |
 * |---------------------------------|------------------------------|-------------------------------------------|
 * | one hop, two hops, all of it    | the node it starts from      | `Ask for the neighbourhood of "bread".` … |
 * | everything before, or after     | the node it starts from      | `Ask for everything that leads to "bread".` |
 * | a path                          | the node it goes to          | `Ask for the path from "flour" to "toast".` |
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ChartEmission } from 'vizfootprint/selection';
import { vizAsTools } from '../../../src/agent/index.js';
import { buildDashboard, layerAddress, type RelationDecl } from '../../../src/def/index.js';
import type { WalkAsk } from '../../../src/session/index.js';
import { createSessionView, sessionSource } from '../adapter/sessionView.js';
import { VizNetwork, type NetworkWalkQuestion } from '../charts/VizNetwork.js';
import { locatePort } from '../contract/locate.js';
import { polyfillPointerEvent } from '../contract/pointerEvent.coverage.helpers.js';
import { selectionForView } from '../contract/selection.js';
import { handFrames, recordingStage, runFrames } from './fakes.coverage.helpers.js';
import { createPointer, onScreen, type ViewOnScreen } from './index.js';

polyfillPointerEvent();
vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
});

const PLACES = { flour: [0, 2], butter: [2, 2], dough: [1, 1], bread: [0, 0], toast: [2, 0] } as const;
type Name = keyof typeof PLACES;
const NAMES = Object.keys(PLACES) as Name[];
const STEPS = [['flour', 'dough'], ['dough', 'bread'], ['bread', 'toast'], ['butter', 'toast']] as const;
const ITEMS_VIEW = layerAddress('recipe', 'items');
const STEPS_VIEW = layerAddress('recipe', 'steps');

/** A small bakery, its network on the page, and an agent whose calls are shown on it. The keys are names, or numbers in both tables. */
async function bakery(numbers: boolean, question?: NetworkWalkQuestion) {
  const key = (name: Name) => (numbers ? NAMES.indexOf(name) + 1 : name);
  const items = NAMES.map((name) => ({ item: key(name), x: PLACES[name][0], y: PLACES[name][1] }));
  const steps = STEPS.map(([uses, makes], i) => ({ step: `s${i}`, uses: key(uses), makes: key(makes) }));
  const end = (column: string, end: 'source' | 'target'): RelationDecl => ({ from: { table: 'steps', column }, to: { table: 'items', column: 'item' }, label: column, end });
  const session = buildDashboard({
    data: { items: { rows: items, key: 'item' }, steps: { rows: steps, key: 'step' } },
    defaultTable: 'items',
    actors: { recipe: { actor: 'user' } },
    encodings: [{ viewId: 'recipe', chartKind: 'network', channels: ['x', 'y'], layers: [
      { layerId: 'steps', table: 'steps', chartKind: 'network', channels: ['source', 'target'], initial: { source: 'uses', target: 'makes' } },
      { layerId: 'items', table: 'items', chartKind: 'network', channels: ['x', 'y', 'key'], initial: { x: 'x', y: 'y', key: 'item' } },
    ] }],
    capabilities: [{ viewId: 'recipe', canProbe: true, encodings: ['point', 'match', 'neighbourhood'] }],
    relations: [end('uses', 'source'), end('makes', 'target')],
  } as never).createSession({ as: 'user' });
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();

  // one page at a time: the arrow finds a chart by its selector
  cleanup();
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 420, 340));
  const locate = locatePort();
  let landed: Promise<unknown> = Promise.resolve();
  const chart = () => (
    <VizNetwork
      directed viewId="recipe" keyField="item" width={420} height={340} locate={locate}
      nodes={items.map((row) => ({ id: String(row.item), cell: row.item, x: row.x, y: row.y, row }))}
      edges={steps.map((row, i) => { const [a, b] = STEPS[i]!; return { source: String(row.uses), target: String(row.makes), sx: PLACES[a][0], sy: PLACES[a][1], tx: PLACES[b][0], ty: PLACES[b][1], row }; })}
      selection={selectionForView(view.getState().selections, STEPS_VIEW)}
      onEmit={() => { throw new Error('a walk is not a pick'); }}
      walk={{ field: 'uses', emit: (emission: ChartEmission) => { landed = view.emit(STEPS_VIEW, emission); }, ...(question && { question }) }}
    />
  );
  const page = render(<div id="recipe">{chart()}</div>);
  const svg = page.container.querySelector('svg')!;
  document.elementFromPoint = () => svg;

  const stage = recordingStage(), frames = handFrames();
  const pointer = createPointer({ stage, frames, reducedMotion: () => false, start: { x: 0, y: 0 } });
  const views: Record<string, ViewOnScreen> = {
    [ITEMS_VIEW]: { locate, element: '#recipe', shows: {}, rowField: 'item' },
    [STEPS_VIEW]: { locate: locatePort(), element: '#recipe', shows: {}, nodes: { viewId: ITEMS_VIEW, field: 'item' } },
  };
  const agent = onScreen(vizAsTools(session), { pointer, views: (id) => views[id] });
  const clause = () => { const { viewId, kind, field, value } = session.log.records.at(-1)!; return JSON.stringify({ viewId, kind, field, value }); };
  return {
    session, stage, clause, key,
    async ask(seed: Name, walk?: WalkAsk) {
      const call = agent.call('viz.dispatch', { verb: 'select', viewId: STEPS_VIEW, field: 'uses', seed: key(seed), ...(walk && { walk }) });
      let answer: unknown;
      void call.then((said) => { answer = said; });
      for (let turn = 0; turn < 50 && answer === undefined; turn++) { await runFrames(frames); await new Promise((done) => { setTimeout(done, 0); }); }
      return call;
    },
    /** Alt and a press, as a person makes it, at a point of the page. */
    async altPress(at: { readonly x: number; readonly y: number }) {
      await act(async () => {
        const on = { clientX: at.x, clientY: at.y, altKey: true, pointerId: 1, isPrimary: true, button: 0 };
        fireEvent.pointerDown(svg, on);
        fireEvent.pointerUp(svg, on);
        await landed;
      });
      await view.refresh();
      page.rerender(<div id="recipe">{chart()}</div>);
    },
  };
}

const NODE = (id: unknown) => `The arrow performed the act on the row "${String(id)}" at its place on screen.`;
const WALKS: readonly (readonly [string, NetworkWalkQuestion | undefined, WalkAsk | undefined, (node: string) => string])[] = [
  ['one hop', undefined, undefined, (node) => `the neighbourhood of ${node}`],
  ['two hops', { derivation: 'ego', hops: 2 }, { derivation: 'ego', hops: 2 }, (node) => `the neighbourhood of ${node} two hops out`],
  ['all of it', { derivation: 'component' }, { derivation: 'component' }, (node) => `everything ${node} connects to`],
  ['everything before', { derivation: 'upstream' }, { derivation: 'upstream' }, (node) => `everything that leads to ${node}`],
  ['everything after', { derivation: 'downstream' }, { derivation: 'downstream' }, (node) => `everything ${node} leads to`],
];

describe.each([['names', false], ['numbers', true]])('a walk an agent asks for, on keys that are %s', (_kind, numbers) => {
  const said = (page: { key(name: Name): string | number }, name: Name) => (numbers ? String(page.key(name)) : `"${name}"`);

  it.each(WALKS)('%s: the arrow presses the node, and a person who alt-presses there lands the same record', async (_walk, question, walk, words) => {
    const page = await bakery(numbers, question);
    const result = await page.ask('bread', walk);
    expect(result).toMatchObject({ ok: true, shown: { status: 'pressed', says: NODE(page.key('bread')) } });
    expect(page.stage.log).toContain(`label Ask for ${words(said(page, 'bread'))}.`);
    const byAgent = page.clause(), spot = page.stage.path.at(-1)!;

    const person = await bakery(numbers, question);
    await person.altPress(spot);
    expect(person.session.log.records).toHaveLength(1);
    expect(person.clause()).toBe(byAgent);
  });

  it('a path: the arrow presses the node it goes to, which is the press that lands it', async () => {
    const path = { derivation: 'path' } as const;
    const page = await bakery(numbers, path);
    await page.ask('flour');
    const start = page.stage.path.at(-1)!;
    expect(await page.ask('flour', { ...path, to: page.key('toast') })).toMatchObject({ ok: true, shown: { status: 'pressed', says: NODE(page.key('toast')) } });
    expect(page.stage.log).toContain(`label Ask for the path from ${said(page, 'flour')} to ${said(page, 'toast')}.`);
    const byAgent = page.clause(), end = page.stage.path.at(-1)!;

    expect(end).not.toEqual(start);

    // a person asks for a path in two presses: where it starts, then where it goes
    const person = await bakery(numbers, path);
    await person.altPress(start);
    await person.altPress(end);
    expect(person.session.log.records).toHaveLength(2);
    expect(person.clause()).toBe(byAgent);
  });

  it('a node that is not on the chart has no place: the walk lands, and the answer says why nothing was drawn', async () => {
    const page = await bakery(numbers);
    const result = await page.ask('nowhere' as Name);
    expect(result).toMatchObject({ ok: true, shown: { status: 'no-place', says: expect.stringMatching(/^the row ".*" has no place on screen: /) } });
    expect(page.stage.log.some((line) => line.startsWith('press '))).toBe(false);
    expect(page.session.log.records).toHaveLength(1);
  });
});
