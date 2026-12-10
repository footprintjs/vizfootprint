// @vitest-environment jsdom
/**
 * The bridge's axis and legend titles print what a person declared for a field
 * (`RenderState.fieldLabels`), through the library's one title rule
 * (`columnTitle`), the same words a built-in chart prints.
 *
 * | spec / state | title |
 * |---|---|
 * | no `fieldLabels` | the field's name — the title Vega-Lite prints for the spec as given (oracle: `compile` of the untouched spec) |
 * | a label and a unit for the field | "label (unit)" |
 * | a label for another field only | the field's name |
 * | a right-to-left label and a unit | the label isolated, the unit after it (`columnTitle`'s isolates) |
 * | the spec's own `title` / `axis.title` / `legend.title` (null too) | the spec's own, untouched |
 * | labels change between updates | the title follows; labels removed → the field's name again |
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { compile, type TopLevelSpec } from 'vega-lite';
import type { View } from 'vega';
import { columnTitle } from 'vizfootprint/def';
import type { RenderRow, RenderState, RendererCallbacks, TitledColumn } from '../../../ui/src/contract/types.js';
import { vegaLiteRenderer } from './vegaLiteRenderer.js';
import { titledChannels, titleOf, withTitleParams, TITLED_CHANNELS } from './titles.js';

beforeAll(() => {
  (HTMLCanvasElement.prototype as unknown as { getContext: () => null }).getContext = () => null;
});

const ROWS: RenderRow[] = Array.from({ length: 6 }, (_, i) => ({ id: `r${String(i)}`, mass: 10 + i, height: 100 + i * 3, kind: ['a', 'b'][i % 2]! }));

const SPEC = {
  mark: 'circle',
  params: [{ name: 'vzfBrush', select: { type: 'interval', encodings: ['x'] } }],
  encoding: {
    x: { field: 'mass', type: 'quantitative' },
    y: { field: 'height', type: 'quantitative' },
    color: { field: 'kind', type: 'nominal' },
  },
} as unknown as TopLevelSpec;

const callbacks = (): RendererCallbacks => ({ emit: () => {}, hover: () => {}, reencodeRequest: () => {}, navigate: () => {} });

function state(fieldLabels?: readonly TitledColumn[]): RenderState {
  return {
    rows: ROWS,
    encodings: {},
    selection: { clauses: new Map(), resolve: 'intersect', selfClauseId: 'vl' },
    hover: null,
    theme: {},
    size: { width: 400, height: 300 },
    ...(fieldLabels === undefined ? {} : { fieldLabels }),
  };
}

function mount(spec: TopLevelSpec) {
  let view!: View;
  const el = document.createElement('div');
  document.body.appendChild(el);
  const mounted = vegaLiteRenderer(spec, { onView: (v) => (view = v) }).mount(el, { protocolVersion: '2.0', viewId: 'vl', callbacks: callbacks() });
  return { el, mounted, view: () => view };
}

/** The title text of each axis and legend vega painted, in the svg. */
async function paintedTitles(view: View, el: HTMLElement): Promise<string[]> {
  await view.runAsync();
  return [...el.querySelectorAll('.role-axis-title text, .role-legend-title text')].map((t) => t.textContent ?? '');
}

/** The axis titles Vega-Lite compiles for the spec AS GIVEN — the oracle for "no label → the field's name, as before". */
function compiledTitles(spec: TopLevelSpec): unknown[] {
  const out = compile(spec).spec as { axes?: { title?: unknown }[]; legends?: { title?: unknown }[] };
  return [...(out.axes ?? []), ...(out.legends ?? [])].map((g) => g.title).filter((t) => t !== undefined && t !== null);
}

describe('the bridge titles its axes and legend with the declared words', () => {
  it('with nothing declared, each title is the field name Vega-Lite prints for the untouched spec', async () => {
    const { el, mounted, view } = mount(SPEC);
    mounted.update(state());
    expect(['x', 'y', 'color'].map((c) => view().signal(`vzf_title_${c}`))).toEqual(['mass', 'height', 'kind']);
    expect(compiledTitles(SPEC)).toEqual(['mass', 'height', 'kind']);
    expect((await paintedTitles(view(), el)).sort()).toEqual(['height', 'kind', 'mass']);
    mounted.unmount();
  });

  it('a declared label and unit reach the axis titles and the legend title', async () => {
    const { el, mounted, view } = mount(SPEC);
    const labels: TitledColumn[] = [
      { field: 'mass', label: 'Mass', unit: 'kg' },
      { field: 'height', unit: 'cm' },
      { field: 'kind', label: 'Kind' },
    ];
    mounted.update(state(labels));
    expect(['x', 'y', 'color'].map((c) => view().signal(`vzf_title_${c}`))).toEqual(['Mass (kg)', 'height (cm)', 'Kind']);
    expect((await paintedTitles(view(), el)).sort()).toEqual(['Kind', 'Mass (kg)', 'height (cm)']);
    mounted.unmount();
  });

  it('the accessible names: each guide names the declared words, and a mark\'s description is what it was (the field)', async () => {
    const { el, mounted, view } = mount(SPEC);
    const before = mount(SPEC);
    before.mounted.update(state());
    await before.view().runAsync();
    const marksBefore = [...before.el.querySelectorAll('.mark-symbol [aria-label]')].map((e) => e.getAttribute('aria-label'));
    before.mounted.unmount();
    mounted.update(state([{ field: 'mass', label: 'Mass', unit: 'kg' }, { field: 'kind', label: 'Kind' }]));
    await view().runAsync();
    const names = [...el.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label') ?? '');
    expect(names.some((n) => n.startsWith("X-axis titled 'Mass (kg)'"))).toBe(true);
    expect(names.some((n) => n.startsWith("Symbol legend titled 'Kind'"))).toBe(true);
    const marks = [...el.querySelectorAll('.mark-symbol [aria-label]')].map((e) => e.getAttribute('aria-label'));
    expect(marks.length).toBe(ROWS.length);
    expect(marks).toEqual(marksBefore);
    expect(marks[0]).toMatch(/^mass: /);
    mounted.unmount();
  });

  it('the title follows the labels from one update to the next, and returns to the field name when they go', () => {
    const { mounted, view } = mount(SPEC);
    mounted.update(state([{ field: 'mass', label: 'Mass' }]));
    expect(view().signal('vzf_title_x')).toBe('Mass');
    mounted.update(state([{ field: 'mass', label: 'Weight', unit: 'g' }]));
    expect(view().signal('vzf_title_x')).toBe('Weight (g)');
    mounted.update(state());
    expect(view().signal('vzf_title_x')).toBe('mass');
    mounted.unmount();
  });

  it('a right-to-left label keeps its unit after it: the words are columnTitle\'s, isolates included', () => {
    const { mounted, view } = mount(SPEC);
    const column = { field: 'mass', label: 'الوزن', unit: 'kg' };
    mounted.update(state([column]));
    expect(view().signal('vzf_title_x')).toBe(columnTitle(column));
    expect(view().signal('vzf_title_x')).toBe('⁨الوزن⁩ (kg)');
    mounted.unmount();
  });

  it('a title the spec gives itself is kept: the consumer chose those words', () => {
    const own = {
      ...SPEC,
      encoding: {
        x: { field: 'mass', type: 'quantitative', title: 'Body mass' },
        y: { field: 'height', type: 'quantitative', axis: { title: null } },
        color: { field: 'kind', type: 'nominal', legend: { title: 'Group' } },
      },
    } as unknown as TopLevelSpec;
    const { mounted, view } = mount(own);
    mounted.update(state([{ field: 'mass', label: 'Mass' }, { field: 'height', label: 'Height' }, { field: 'kind', label: 'Kind' }]));
    for (const c of ['x', 'y', 'color']) expect(() => view().signal(`vzf_title_${c}`)).toThrow();
    mounted.unmount();
  });
});

describe('titles.ts — the pieces', () => {
  it.each([
    ['no encoding', undefined, []],
    ['an encoding that is not a record', [], []],
    ['a channel with no field', { x: { value: 3 } }, []],
    ['a field that is not a string', { x: { field: { repeat: 'row' } } }, []],
    ['a channel that draws no guide', { tooltip: { field: 'mass' }, detail: { field: 'kind' } }, []],
    ['own title on the definition', { x: { field: 'mass', title: 'M' } }, []],
    ['own axis title', { x: { field: 'mass', axis: { title: 'M' } } }, []],
    ['own legend title, null', { color: { field: 'kind', legend: { title: null } } }, []],
    ['no axis drawn (axis: null)', { y: { field: 'height', axis: null } }, []],
    ['no legend drawn (legend: null)', { color: { field: 'kind', legend: null } }, []],
    ['an axis object without a title', { x: { field: 'mass', axis: { grid: false } } }, [{ channel: 'x', guide: 'axis', field: 'mass', param: 'vzf_title_x' }]],
    ['a legend channel', { shape: { field: 'kind' } }, [{ channel: 'shape', guide: 'legend', field: 'kind', param: 'vzf_title_shape' }]],
  ])('titledChannels: %s', (_name, encoding, titled) => {
    expect(titledChannels(encoding)).toEqual(titled);
  });

  it('titles every guide channel, in the table\'s order', () => {
    const encoding = Object.fromEntries([...TITLED_CHANNELS].reverse().map((c) => [c, { field: `f_${c}` }]));
    expect(titledChannels(encoding).map((t) => t.channel)).toEqual([...TITLED_CHANNELS]);
  });

  it.each([
    ['no labels', undefined, 'mass'],
    ['a label for another field', [{ field: 'height', label: 'Height' }], 'mass'],
    ['a label and a unit', [{ field: 'mass', label: 'Mass', unit: 'kg' }], 'Mass (kg)'],
    ['a label nobody can see', [{ field: 'mass', label: '​' }], 'mass'],
  ])('titleOf: %s', (_name, labels, title) => {
    expect(titleOf('mass', labels as readonly TitledColumn[] | undefined)).toBe(title);
  });

  it('withTitleParams leaves a spec with nothing to title as it was, and adds params beside the spec\'s own', () => {
    const plain = { mark: 'circle', encoding: { x: { value: 1 } } };
    expect(withTitleParams(plain, [])).toEqual(plain);
    const noParams = withTitleParams({ mark: 'circle', encoding: { x: { field: 'mass' } } }, [{ channel: 'x', guide: 'axis', field: 'mass', param: 'vzf_title_x' }]);
    expect(noParams).toEqual({ mark: 'circle', encoding: { x: { field: 'mass', axis: { title: { signal: 'vzf_title_x' } } } }, params: [{ name: 'vzf_title_x', value: 'mass' }] });
    const withOwn = withTitleParams(
      { params: [{ name: 'p' }], encoding: { color: { field: 'kind', legend: { orient: 'top' } } } },
      [{ channel: 'color', guide: 'legend', field: 'kind', param: 'vzf_title_color' }],
    );
    expect(withOwn['encoding']).toEqual({ color: { field: 'kind', legend: { orient: 'top', title: { signal: 'vzf_title_color' } } } });
    expect(withOwn['params']).toEqual([{ name: 'p' }, { name: 'vzf_title_color', value: 'kind' }]);
  });
});
