// @vitest-environment jsdom
/** Edges of several kinds on a map of boxes: a line that stands for others claims a kind only when every row under it is of that kind. */
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { layered } from 'vizfootprint/analysis';
import type { Row } from 'vizfootprint/data';
import type { NetworkMap } from 'vizfootprint/interaction';
import { openShop, PLACES, settled, shopDef, VIEWS } from '../../adapter/shop.fixture.js';
import { createDashboardContext, DashboardContextProvider } from '../../chartContext/index.js';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { staticPlot } from '../../export/staticSvg.js';
import { chartWarnings } from '../../export/warnings.js';
import { edgeKinds } from '../edgeKinds/edgeKinds.js';
import { autoLayout, networkMaps, VizNetwork } from '../VizNetwork.js';
import { drawShop } from './inside.fixture.js';

polyfillPointerEvent();
vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
afterEach(() => { cleanup(); document.body.innerHTML = ''; });

const HOW = ['van', 'bike', 'van', 'van', null, 'bike'];
const ENDS = [['till', 'oven'], ['till', 'shelf'], ['oven', 'shelf'], ['mixer', 'oven'], ['van', 'shelf'], ['till', 'mixer']] as const;
const ROWS: readonly Row[] = ENDS.map(([from, to], at) => ({ ask: `ask${at}`, from, to, how: HOW[at]! }));
const def = (rows: readonly Row[] = ROWS) => shopDef({ asks: { rows, key: 'ask' } as never });
const edgeChannels = { kind: 'how' };
const kinds = { van: { label: 'By van' }, bike: { label: 'By bike', line: 'dashed' as const } };
const drawn = (options: Parameters<typeof drawShop>[0] = {}) => drawShop({ def: def(), edgeChannels, ...options, renderer: { kinds, ...options.renderer } });
type Shop = Awaited<ReturnType<typeof drawShop>>;

/** Each line as it looks: the dash of its kind, `double` where it stands for several kinds, or `plain`. */
const looks = (shop: Shop) => [...shop.el.querySelectorAll('[data-edge] .vzf-net-edge')].map((line) => (
  line.classList.contains('vzf-net-double') ? 'double' : line.classList.contains('vzf-net-kind') ? line.querySelector('path')!.style.strokeDasharray : 'plain'));
const words = (shop: Shop) => [...shop.el.querySelectorAll('[data-edge]')].map((_, at) => shop.over(shop.middleOf(at)));
const entry = (shop: Shop, name: string) => [...shop.el.querySelectorAll('.vzf-net-kinds [role="button"]')].find((each) => each.textContent === name)!;
const selectedLines = (shop: Shop) => [...shop.el.querySelectorAll('[data-edge]')].map((line) => line.querySelector('.vzf-selected') !== null);

describe('a line that stands for others', () => {
  it('has the look and the word of a kind when every row under it has that kind, and else it is two thin lines and counts them', async () => {
    const shop = await drawn();
    expect(looks(shop)).toEqual(['double', 'none']);
    expect(words(shop)).toEqual(['front to back, stands for 3 lines. Several kinds: 1 By van, 2 By bike.', expect.stringContaining('No kind given.')]);
    await shop.press('back');
    expect(words(shop).filter((each) => each!.includes('Several kinds'))).toHaveLength(looks(shop).filter((look) => look === 'double').length);
    expect(shop.el.querySelectorAll('.vzf-net-links .vzf-net-gap')).toHaveLength(looks(shop).filter((look) => look === 'double').length);
  });

  it('is explained by the last entry of a legend that is the same on every map, with the very look of the line', async () => {
    const shop = await drawn();
    const read = () => [...shop.el.querySelectorAll('.vzf-net-kinds')].map((legend) => [...legend.querySelectorAll('text')].map((entry) => entry.textContent));
    const legend = shop.el.querySelector('.vzf-net-below')!, all = [['By van', 'By bike', 'no kind given', 'several kinds']];
    const [entry, line] = [legend.querySelector('[role="img"][aria-label="several kinds"] line')!, shop.el.querySelector('[data-edge] .vzf-net-edge')!];
    expect(entry.getAttribute('class')).toBe(line.getAttribute('class'));
    expect(read()).toEqual(all);
    const height = legend.getAttribute('height');
    await shop.pick('dept', 'bakery');
    expect([read(), shop.el.querySelector('.vzf-net-below')!.getAttribute('height')]).toEqual([all, height]);
  });

  it('is a line with a gap along all of it, both up to the foot of the arrowhead, where a line of one kind goes on to the tip', async () => {
    const numbers = (text: string | null) => text!.match(/-?[\d.]+/g)!.map(Number);
    // both ways between the two areas: of one kind to the back and of several to the front, so the two lines are bowed
    const rows = [...ROWS.map((row) => ({ ...row, how: 'van' })), ...['van', 'bike'].map((how, at): Row => ({ ask: `back${at}`, from: 'oven', to: 'till', how }))];
    for (const [given, shapes] of [[ROWS, ['L', 'L']], [rows, ['Q', 'L', 'Q']]] as const) {
      const shop = await drawn({ def: def(given) }), seen = new Set<string>();
      expect([...shop.el.querySelectorAll('[data-edge] path:not(.vzf-net-gap)')].map((line) => /[LQC]/.exec(line.getAttribute('d')!)![0])).toEqual(shapes);
      shop.el.querySelectorAll('[data-edge] .vzf-net-edge').forEach((edge, at) => {
        const [line, ...rest] = [...edge.children], head = rest.pop()!, [look] = [looks(shop)[at]!];
        const [tipX, tipY, aX, aY, bX, bY] = numbers(head.getAttribute('points')) as [number, number, number, number, number, number];
        const [x, y] = numbers(line!.getAttribute('d')).slice(-2) as [number, number], [toX, toY] = look === 'double' ? [(aX + bX) / 2, (aY + bY) / 2] : [tipX, tipY];
        expect([x, y], `line ${at}`).toEqual([expect.closeTo(toX, 1), expect.closeTo(toY, 1)]);
        expect(rest.map((gap) => [gap.getAttribute('class'), gap.getAttribute('d')])).toEqual(look === 'double' ? [['vzf-net-gap', line!.getAttribute('d')]] : []);
        seen.add(look);
      });
      expect([...seen].sort()).toEqual(['double', 'none']);
    }
  });

  it('gets thicker under the pointer, as any other line', async () => {
    const shop = await drawn();
    shop.over(shop.middleOf(0));
    expect(shop.el.querySelector('[data-edge] .vzf-net-edge')!.getAttribute('class')).toBe('vzf-net-edge vzf-net-kind vzf-net-double vzf-net-pointed');
  });

  it('is plain and says nothing of kinds when the host left out a row under it', async () => {
    const shop = await drawn({ rows: (table, rows) => (table === 'asks' ? rows.filter(({ ask }) => ask !== 'ask0') : rows) });
    expect(looks(shop)[0]).toBe('plain');
    expect(words(shop)[0]).toBe('front to back, stands for 3 lines.');
  });

  it('is counted by every row it stands for, where the assistant reads the kinds', async () => {
    const context = createDashboardContext({ includeValues: true });
    const { session, view } = openShop(def());
    await view.refresh();
    const maps = networkMaps(session, view, { views: VIEWS });
    await settled(maps as never);
    render(
      <DashboardContextProvider context={context}>
        <VizNetwork viewId="map" keyField="place" maps={maps.getState()} layout={autoLayout(layered)} edgeKinds={edgeKinds({ field: 'how' })}
          nodes={PLACES.map((row) => ({ id: String(row['place']), x: NaN, y: NaN, row }))} edges={ROWS.map((row) => ({ source: String(row['from']), target: String(row['to']), sx: NaN, sy: NaN, tx: NaN, ty: NaN, row }))} />
      </DashboardContextProvider>,
    );
    // an edge inside a closed box is under no line
    const rows = (maps.getState() as unknown as { readonly map: NetworkMap }).map.edges.flatMap(({ row, rows: under = [row] }) => under);
    expect(rows.length).toBeLessThan(ROWS.length);
    const count = (kind: string | null) => rows.filter((row) => HOW[row] === kind).length;
    expect(JSON.stringify(context.read())).toContain(`"edgesPerKind":"${count('bike')}, ${count('van')}, ${count(null)}"`);
    maps.dispose();
  });

  it('on every map of many shops, by an answer worked out from the rows alone', async () => {
    let state = 7;
    const upTo = (n: number) => { state = (state * 1103515245 + 12345) % 2147483648; return Math.floor((state / 2147483648) * n); };
    const keys = PLACES.map(({ place }) => String(place));
    let mixed = 0, same = 0;
    for (let shops = 0; shops < 6; shops += 1) {
      const rows = Array.from({ length: 14 }, (_, at): Row => ({ ask: `a${at}`, from: keys[upTo(6)]!, to: keys[upTo(6)]!, how: ['van', 'van', 'bike', null][upTo(4)]! }));
      const shop = await drawn({ def: def(rows) });
      for (const [field, value] of [[], ['area', 'back'], ['dept', 'bakery'], ['dept', 'store'], ['area', 'front'], ['dept', 'sales']] as const) {
        if (field) await shop.pick(field, value);
        const lines = [...shop.el.querySelectorAll('[data-edge]')];
        expect(lines).toHaveLength(shop.map().edges.length);
        shop.map().edges.forEach(({ row, rows: under = [row] }, at) => {
          const each = under.map((of) => rows[of]!['how']), one = new Set(each).size === 1;
          if (one) same += 1; else mixed += 1;
          const look = looks(shop)[at]!; // van and no kind are solid, bike is dashed
          expect(['double', 'none', 'plain'].includes(look) ? look : 'dashed', `${String(value)}, line ${at}: ${each.join()}`).toBe(!one ? 'double' : each[0] === 'bike' ? 'dashed' : 'none');
        });
      }
    }
    expect([mixed > 10, same > 10]).toEqual([true, true]);
  }, 60_000);
});

describe('a kind that is selected', () => {
  it('from the legend, on any map: its lines are marked, and so is one that stands for some of them and says how many, and the map stays', async () => {
    const shop = await drawn();
    await shop.press('back');
    const map = shop.map().path;
    await shop.settle(() => fireEvent.click(entry(shop, 'By van')));
    expect(shop.sent.at(-1)).toEqual({ address: 'map~asks', emission: { rawValue: 'van', encoding: { kind: 'point', field: 'how' } } });
    expect(shop.map().path).toEqual(map);
    const holdsVan = () => shop.map().edges.map(({ row, rows = [row] }) => rows.some((of) => HOW[of] === 'van'));
    expect(selectedLines(shop)).toEqual(holdsVan());
    const some = shop.map().edges.findIndex(({ rows }) => rows?.some((row) => HOW[row] === 'van'));
    expect(words(shop)[some]).toMatch(/of them selected\.$/);
    await shop.pressStep('All');
    expect([selectedLines(shop), holdsVan()]).toEqual([[true, false], [true, false]]);
    expect(words(shop)[0]).toBe('front to back, stands for 3 lines. Several kinds: 1 By van, 2 By bike. 1 of them selected.');
    // no press selects that line, and none lets it go: the kind is let go of where it was picked
    const steps = shop.steps();
    await shop.pressLine(0);
    expect([shop.steps(), selectedLines(shop)]).toEqual([steps, [true, false]]);
    await shop.settle(() => fireEvent.click(entry(shop, 'By van')));
    expect(selectedLines(shop)).toEqual([false, false]);
    // and "all but the bike" picks no line either
    await shop.settle(async () => {
      expect(await shop.session.dispatch({ verb: 'select', viewId: 'map~asks', field: 'how', values: ['bike'], exclude: true, cause: { requestedBy: 'agent', computedBy: 'agent', intent: 'test' } })).toMatchObject({ ok: true });
      await shop.view.refresh();
    });
    expect([selectedLines(shop), words(shop)[0]]).toEqual([[false, false], 'front to back, stands for 3 lines. Several kinds: 1 By van, 2 By bike. 1 of them selected.']);
  });

  it.each([['is there', 'none', true], ['was left out by the host, because nobody knows its kind then', 'ask3', false]])('chooses a line or not: its row %s', async (_, left, chosen) => {
    const shop = await drawn({ rows: (table, rows) => (table === 'asks' ? rows.filter(({ ask }) => ask !== left) : rows) });
    await shop.pick('dept', 'bakery');
    await shop.settle(() => fireEvent.click(entry(shop, 'By van')));
    expect(shop.sent).toHaveLength(1);
    expect(selectedLines(shop)[shop.map().edges.findIndex(({ row }) => row === 3)]).toBe(chosen);
  });

  it('and a node: letting go takes one of them at a time, the lines first, and both land', async () => {
    const shop = await drawn();
    await shop.pick('dept', 'bakery');
    await shop.press('oven');
    await shop.settle(() => fireEvent.click(entry(shop, 'By van')));
    await shop.settle(() => shop.svg().focus());
    const held = () => shop.view.getState().selections.map(({ viewId, field }) => [viewId, field]);
    const steps = shop.steps();
    await shop.key('Delete');
    expect([shop.steps(), held(), shop.path()]).toEqual([steps + 1, [['map~places', 'place']], ['All', 'back', 'bakery']]);
    await shop.key('Delete');
    expect([shop.steps(), held(), shop.path()]).toEqual([steps + 2, [['map~places', 'dept']], ['All', 'back', 'bakery']]);
    // two at once: the second waits for the first, so a session refuses neither
    await shop.press('oven');
    await shop.settle(() => fireEvent.click(entry(shop, 'By van')));
    await shop.settle(() => { for (const _ of [1, 2]) fireEvent.keyDown(shop.svg(), { key: 'Delete' }); });
    expect([shop.steps(), held()]).toEqual([steps + 6, [['map~places', 'dept']]]);
  });

  it('is let go of where no edge can be pressed, and a press on a line then says that there is nothing to select', async () => {
    const shop = await drawn({ renderer: { edgeKeyField: undefined } });
    await shop.pick('dept', 'bakery');
    const own = shop.map().edges.findIndex(({ rows }) => !rows);
    const steps = shop.steps();
    await shop.pressLine(own);
    expect([shop.steps(), shop.said()]).toEqual([steps, 'This drawing has no edge layer to select in.']);
    await shop.settle(() => fireEvent.click(entry(shop, 'By van')));
    await shop.settle(() => shop.svg().focus());
    await shop.key('Delete');
    expect(shop.view.getState().selections.map(({ field }) => field)).toEqual(['dept']);
  });
});

it('Delete lets go of the node where the chart has no say over the lines, whatever is selected of them elsewhere', async () => {
  const shop = await drawShop({ renderer: { edgeKeyField: undefined } });
  await shop.settle(async () => {
    expect(await shop.session.dispatch({ verb: 'select', viewId: 'map~asks', field: 'ask', value: 'ask3', cause: { requestedBy: 'agent', computedBy: 'agent', intent: 'test' } })).toMatchObject({ ok: true });
    await shop.view.refresh();
  });
  await shop.press('van');
  await shop.settle(() => shop.svg().focus());
  await shop.key('Delete');
  expect(shop.view.getState().selections.map(({ viewId }) => viewId)).toEqual(['map~asks']);
});

it('the exported picture has the map with the legend under it, and the path stays on the page', async () => {
  const shop = await drawn();
  await shop.press('back');
  const { drawing } = staticPlot(shop.el, document, chartWarnings(shop.el).nodes);
  expect([...drawing.querySelectorAll('.vzf-net-box-name, text')].map((text) => text.textContent)).toEqual(expect.arrayContaining(['bakery', 'store', 'front', 'By van', 'By bike']));
  expect(drawing.querySelectorAll('path').length).toBeGreaterThanOrEqual(shop.lines());
  expect(shop.path()).toEqual(['All', 'back']);
});

it('what the path says of a selection that is not on the map is said once on the page, and stands under an exported picture', async () => {
  const shop = await drawn();
  await shop.settle(async () => {
    for (const [viewId, field, value] of [['map~asks', 'ask', 'ask3'], ['map~places', 'dept', 'cellar']] as const) {
      expect(await shop.session.dispatch({ verb: 'select', viewId, field, value, cause: { requestedBy: 'agent', computedBy: 'agent', intent: 'test' } })).toMatchObject({ ok: true });
    }
    await shop.view.refresh();
  });
  const [gone, still, omitted] = ['cellar is not in the table now.', 'The edge from mixer to oven is still selected.', 'Not on this map: 2 edges inside a box here.'];
  for (const sentence of [gone, still, omitted]) expect(shop.el.textContent!.split(sentence), sentence).toHaveLength(2);
  expect(chartWarnings(shop.el).words).toEqual(expect.arrayContaining([gone, still, omitted]));
  expect(new Set(chartWarnings(shop.el).words).size).toBe(chartWarnings(shop.el).words.length);
});
