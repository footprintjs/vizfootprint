// @vitest-environment jsdom
/**
 * LETTING GO OF THE NODES AND THE EDGES IN ONE GESTURE: one step for each, the nodes first, both sent at once.
 *
 * | the host             | what it does with the two                                        |
 * |----------------------|------------------------------------------------------------------|
 * | keeps its own state  | lets go of both                                                  |
 * | is a session         | lands the first. The edges stay selected until the next gesture  |
 *
 * The chart never sends a step later, so a step back in time records nothing.
 */
import { useState } from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ChartEmission } from 'vizfootprint/selection';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { selectionForView } from '../../contract/selection.js';
import type { SelectionView } from '../../index.js';
import { edgeKinds } from '../edgeKinds/edgeKinds.js';
import { VizNetwork, type VizNetworkProps } from '../VizNetwork.js';
import { itemKey, middleOfLine, openBakery, type BakeryOptions } from './session.coverage.helpers.js';

polyfillPointerEvent();
vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
const pages: { unmount(): void }[] = [];
afterEach(() => { cleanup(); for (const page of pages.splice(0)) act(() => page.unmount()); document.body.replaceChildren(); });

const EMPTY = { clientX: 3, clientY: 3 };
const pressAt = (svg: Element, at: object) => { for (const what of ['pointerDown', 'pointerUp'] as const) fireEvent[what](svg, { ...at, pointerId: 1, isPrimary: true, button: 0 }); };
const middleOf = (el: Element, name: string) => { const [x, y] = /\((.*)\)/.exec(el.querySelector(`[data-node="${itemKey(name)}"]`)!.getAttribute('transform')!)![1]!.split(',').map(Number); return { clientX: x!, clientY: y! }; };
const letGo = { 'by key': (svg: Element) => { act(() => (svg as SVGSVGElement).focus()); fireEvent.keyDown(svg, { key: 'Delete' }); }, 'by pointer': (svg: Element) => pressAt(svg, EMPTY) } as const;

async function open(options: BakeryOptions = {}) {
  const el = document.body.appendChild(document.createElement('div'));
  const page = await openBakery(el, { how: ['hand', 'oven'], renderer: { edgeKeyField: 'step' }, ...options, within: act });
  pages.push(page);
  const svg = el.querySelector('svg')!;
  return {
    ...page, el, svg, press: (at: object) => page.settle(() => pressAt(svg, at)),
    kind: () => { fireEvent.click(el.querySelector('.vzf-net-kinds [role="button"]')!); },
    selected: () => el.querySelectorAll('.vzf-selected, [aria-pressed="true"]').length,
    layers: (from: number) => page.sent.slice(from).map(({ address, emission }) => [address, emission.rawValue]),
  };
}
type Page = Awaited<ReturnType<typeof open>>;
const HELD: readonly (readonly [string, (page: Page) => Promise<unknown>, object])[] = [
  ['nodes and an edge', ({ press, el }) => press(middleOfLine(el.querySelectorAll('[data-edge]')[1]!)), { kind: 'point', field: 'step' }],
  ['nodes and a walk', ({ press, el }) => press({ ...middleOf(el, 'dough'), altKey: true }), { kind: 'neighbourhood' }],
  ['nodes and a kind', ({ settle, kind }) => settle(kind), { kind: 'point', field: 'how' }],
];
const EVERY = HELD.flatMap(([what, select, clause]) => (['by key', 'by pointer'] as const).map((how) => [what, how, select, clause] as const));
const [NODES, EDGES] = ['recipe~items', 'recipe~steps'];

/** Both layers hold something, the edges last. */
async function both(select: (page: Page) => Promise<unknown>, options?: BakeryOptions) {
  const page = await open(options);
  await page.press(middleOf(page.el, 'bread'));
  await select(page);
  expect(page.selected()).toBeGreaterThan(0);
  return { ...page, records: page.session.log.records.length, before: page.sent.length };
}

const HOSTS: [string, BakeryOptions][] = [['a page', {}], ['a slow source', { slow: 15 }], ['a page that hands no answer back', { silent: true }]];
describe.each(HOSTS)('on a real session, in %s', (_host, options) => {
  it.each(EVERY)('%s: both steps are sent at once %s, and the next one takes the edges', async (_what, how, select, clause) => {
    const { svg, session, settle, selected, view, records, layers, before } = await both(select, options);
    expect(session.log.records.at(-1)).toMatchObject({ viewId: EDGES, ...clause });
    let atOnce: unknown;
    await settle(() => { letGo[how](svg); atOnce = layers(before); });
    expect([atOnce, layers(before)]).toEqual([[[NODES, null], [EDGES, null]], atOnce]);
    // the session takes one of two steps that were made from the same state
    expect(session.log.records.slice(records)).toMatchObject([{ viewId: NODES, field: 'item', value: null }]);
    expect(selected()).toBeGreaterThan(0);
    await settle(() => { letGo[how](svg); });
    expect(session.log.records.slice(records + 1)).toMatchObject([{ viewId: EDGES, ...clause, value: null }]);
    expect([selected(), view.getState().selections]).toEqual([0, []]);
    expect(session.gaps()).toMatchObject([{ code: 'stale-offer', target: EDGES }]); // the one it refused
  });

  const MOMENTS = [['before the first step landed', 0], ['as soon as it is in the record', 1]] as const;
  it.each(HELD.flatMap(([what, select]) => MOMENTS.map(([when, landed]) => [what, when, select, landed] as const)))('%s: a step back %s records nothing more', async (_what, _when, select, landed) => {
    const { svg, session, settle, view, records, layers, before } = await both(select, options);
    await settle(async () => {
      letGo['by key'](svg);
      while (session.log.records.length < records + landed) await new Promise((done) => { setTimeout(done); });
      await view.stepBack();
    });
    await settle(() => view.stepForward());
    await settle(() => view.stepBack());
    expect(session.log.records).toHaveLength(records + landed);
    expect(layers(before)).toHaveLength(2);
  });
});

describe('in a host that keeps its selection in plain React state', () => {
  type State = { readonly nodes?: Partial<SelectionView>; readonly edges?: Partial<SelectionView> };
  const nodes = [['flour', 0, 0], ['dough', 4, 0], ['bread', 4, 4]].map(([id, x, y]) => ({ id: id as string, x: x as number, y: y as number, row: { item: id } }));
  const edges = [[0, 1], [1, 2]].map(([a, b], i) => ({ source: nodes[a!]!.id, target: nodes[b!]!.id, sx: nodes[a!]!.x, sy: nodes[a!]!.y, tx: nodes[b!]!.x, ty: nodes[b!]!.y, row: { step: `s${i}`, how: 'hand' } }));
  const point = (viewId: string, field: string, value: unknown): Partial<SelectionView> => ({ viewId, field, kind: 'point', value } as never);
  const FLOUR = point('nodes', 'item', 'flour'), S1 = point('edges', 'step', 's1');
  const fold = (clause: Partial<SelectionView> | undefined, viewId: string) => selectionForView((clause ? [clause] : []) as readonly SelectionView[], viewId);

  function page(first: State, props: Partial<VizNetworkProps> = {}) {
    const sent: string[] = [];
    function Host() {
      const [state, setState] = useState(first);
      const voice = (layer: 'nodes' | 'edges') => (emission: ChartEmission) => {
        sent.push(layer);
        expect(emission.rawValue).toBeNull();
        setState((now) => ({ ...now, [layer]: undefined }));
      };
      return <VizNetwork keyField="item" nodes={nodes} edges={edges} selection={fold(state.nodes, 'nodes')} edgeSelection={fold(state.edges, 'edges')} onEmit={voice('nodes')} edgePress={{ field: 'step', emit: voice('edges') }} {...props} />;
    }
    const { container } = render(<Host />);
    return { svg: container.querySelector('svg')!, sent, selected: () => container.querySelectorAll('.vzf-selected').length };
  }
  const BOTH: State = { nodes: FLOUR, edges: S1 };

  it.each(Object.entries(letGo))('lets go of both at once %s', (_how, gesture) => {
    const { svg, sent, selected } = page(BOTH);
    expect(selected()).toBe(2);
    gesture(svg);
    expect([sent, selected()]).toEqual([['nodes', 'edges'], 0]);
  });

  it.each([['the nodes', { nodes: FLOUR }, 'nodes'], ['the edges', { edges: S1 }, 'edges']] as const)('sends one emission when only %s are selected', (_what, state, layer) => {
    const { svg, sent } = page(state);
    letGo['by key'](svg);
    expect(sent).toEqual([layer]);
  });

  it('sends the edges when the nodes take no press', () => {
    const { svg, sent } = page(BOTH, { onEmit: undefined } as never);
    letGo['by key'](svg);
    expect(sent).toEqual(['edges']);
  });

  it('lets go of an edge beside kinds that are only drawn', () => {
    const { svg, sent } = page({ edges: point('edges', 'how', 'hand') }, { edgeKinds: edgeKinds({ field: 'how' }) });
    letGo['by key'](svg);
    expect(sent).toEqual(['edges']);
  });

  it('lets go of keys that are big integers', () => {
    const [one, two] = [2n ** 60n, 2n ** 60n + 1n];
    const big = nodes.map((node, i) => ({ ...node, id: String(one + BigInt(i)), cell: one + BigInt(i) }));
    const lines = edges.map((edge, i) => ({ ...edge, source: big[i]!.id, target: big[i + 1]!.id, row: { step: one + BigInt(i) } }));
    const { svg, sent, selected } = page({ nodes: point('nodes', 'item', one), edges: point('edges', 'step', two) }, { nodes: big, edges: lines });
    expect(selected()).toBe(2);
    letGo['by key'](svg);
    expect([sent, selected()]).toEqual([['nodes', 'edges'], 0]);
  });

  it('sends the walk that the host folds into the one selection it passes', () => {
    const walk = { viewId: 'edges', kind: 'neighbourhood', field: 'source', fields: ['source', 'target'], value: { seed: 'dough', derivation: 'ego', hops: 1, ids: ['dough', 'bread'] } } as never as SelectionView;
    const sent: unknown[] = [];
    const { container } = render(
      <VizNetwork keyField="item" nodes={nodes} edges={edges} selection={selectionForView([FLOUR, walk] as readonly SelectionView[], 'nodes')} directed
        onEmit={() => { sent.push('nodes'); }} walk={{ field: 'source', emit: ({ encoding }) => { sent.push(encoding.kind); } }} />,
    );
    letGo['by key'](container.querySelector('svg')!);
    expect(sent).toEqual(['nodes', 'neighbourhood']);
  });
});
