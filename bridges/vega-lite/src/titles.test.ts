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
import { fieldNameOf, paramWords, titlePlan, titleOf, withTitleParams, TITLED_CHANNELS } from './titles.js';
import { validateVegaLiteSpec } from './specGate.js';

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
    expect([0, 1, 2].map((n) => view().signal(`vzf_title_${String(n)}`))).toEqual(['mass', 'height', 'kind']);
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
    expect([0, 1, 2].map((n) => view().signal(`vzf_title_${String(n)}`))).toEqual(['Mass (kg)', 'height (cm)', 'Kind']);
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
    expect(view().signal('vzf_title_0')).toBe('Mass');
    mounted.update(state([{ field: 'mass', label: 'Weight', unit: 'g' }]));
    expect(view().signal('vzf_title_0')).toBe('Weight (g)');
    mounted.update(state());
    expect(view().signal('vzf_title_0')).toBe('mass');
    mounted.unmount();
  });

  it('a right-to-left label keeps its unit after it: the words are columnTitle\'s, isolates included', () => {
    const { mounted, view } = mount(SPEC);
    const column = { field: 'mass', label: 'الوزن', unit: 'kg' };
    mounted.update(state([column]));
    expect(view().signal('vzf_title_0')).toBe(columnTitle(column));
    expect(view().signal('vzf_title_0')).toBe('⁨الوزن⁩ (kg)');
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
    for (const n of [0, 1, 2]) expect(() => view().signal(`vzf_title_${String(n)}`)).toThrow();
    mounted.unmount();
  });
});

/** A mounted spec's painted guide titles, sorted, under `fieldLabels`. */
async function titlesPainted(spec: TopLevelSpec, fieldLabels?: readonly TitledColumn[]): Promise<string[]> {
  const { el, mounted, view } = mount(spec);
  mounted.update(state(fieldLabels));
  const titles = (await paintedTitles(view(), el)).sort();
  mounted.unmount();
  return titles;
}

/** What Vega-Lite paints for the spec AS GIVEN, through the same mount path but with no bridge titles: the oracle for "no label → exactly as before". */
function untitledTitles(spec: TopLevelSpec): unknown[] {
  return compiledTitles(spec).map((t) => (typeof t === 'string' ? t : JSON.stringify(t))).sort();
}

describe('fix round 1 — one title per field, a ranged axis, an escaped dot, a reserved name', () => {
  const MERGED = {
    mark: 'point',
    params: [{ name: 'vzfBrush', select: { type: 'interval', encodings: ['x'] } }],
    encoding: {
      x: { field: 'mass', type: 'quantitative' },
      y: { field: 'height', type: 'quantitative' },
      color: { field: 'kind', type: 'nominal' },
      shape: { field: 'kind', type: 'nominal' },
    },
  } as unknown as TopLevelSpec;

  it('color and shape on one field paint ONE legend titled with the field, as Vega-Lite does — never "[object Object], [object Object]"', async () => {
    expect(untitledTitles(MERGED)).toEqual(['height', 'kind', 'mass']);
    expect(await titlesPainted(MERGED)).toEqual(['height', 'kind', 'mass']);
    expect(await titlesPainted(MERGED, [])).toEqual(['height', 'kind', 'mass']);
  });

  it('…and with a label declared for that field, the one legend says it', async () => {
    expect(await titlesPainted(MERGED, [{ field: 'kind', label: 'Kind' }])).toEqual(['Kind', 'height', 'mass']);
  });

  const RANGED = {
    mark: 'bar',
    params: [{ name: 'vzfBrush', select: { type: 'interval', encodings: ['x'] } }],
    encoding: {
      x: { field: 'mass', type: 'quantitative' },
      x2: { field: 'end' },
      y: { field: 'low', type: 'quantitative' },
      y2: { field: 'high' },
    },
  } as unknown as TopLevelSpec;

  it('a ranged axis with no labels is titled exactly as Vega-Lite titles it: both fields, joined', async () => {
    expect(untitledTitles(RANGED)).toEqual(['low, high', 'mass, end']);
    expect(await titlesPainted(RANGED)).toEqual(['low, high', 'mass, end']);
  });

  it('a ranged axis with labels names each field by its own declared words', async () => {
    expect(await titlesPainted(RANGED, [{ field: 'mass', label: 'Mass', unit: 'kg' }, { field: 'high', label: 'High' }])).toEqual(['Mass (kg), end', 'low, High']);
  });

  it('a spec field with an escaped dot finds the column it names, and with no label keeps Vega-Lite\'s title', async () => {
    const dotted = {
      mark: 'circle',
      params: [{ name: 'vzfBrush', select: { type: 'interval', encodings: ['x'] } }],
      encoding: { x: { field: 'a\\.b', type: 'quantitative' }, y: { field: 'height', type: 'quantitative' } },
    } as unknown as TopLevelSpec;
    expect(untitledTitles(dotted)).toEqual(['a\\.b', 'height']);
    expect(await titlesPainted(dotted)).toEqual(['a\\.b', 'height']);
    expect(await titlesPainted(dotted, [{ field: 'a.b', label: 'Ratio' }])).toEqual(['Ratio', 'height']);
  });

  it('a spec param named with the title prefix is refused in words at the gate, not by vega at mount', () => {
    const clash = { ...SPEC, params: [...(SPEC as unknown as { params: unknown[] }).params, { name: 'vzf_title_x', value: 1 }] } as unknown as TopLevelSpec;
    const result = validateVegaLiteSpec(clash);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.map((i) => i.detail)).toEqual([
        'the param "vzf_title_x" begins with "vzf_title_", which the bridge keeps for its axis and legend titles — rename the param',
      ]);
    }
    expect(() => vegaLiteRenderer(clash)).toThrow(/vzf_title_x/);
  });
});

describe('fix round 2 — no join lets one part\'s direction reach another', () => {
  const FSI = String.fromCharCode(0x2068);
  const PDI = String.fromCharCode(0x2069);
  const RLO = String.fromCharCode(0x202e);
  const ranged = (x: string, x2: string) =>
    ({
      mark: 'bar',
      params: [{ name: 'vzfBrush', select: { type: 'interval', encodings: ['y'] } }],
      encoding: { x: { field: x, type: 'quantitative' }, x2: { field: x2 }, y: { field: 'height', type: 'quantitative' } },
    }) as unknown as TopLevelSpec;
  /** The part of `title` before its join: each override it holds is closed (BD9) before the ", " that follows. */
  const overrideStaysInItsPart = (title: string): boolean => {
    const join = title.indexOf(`${PDI}, `) >= 0 ? title.indexOf(`${PDI}, `) + 1 : title.indexOf(', ');
    const parts = [title.slice(0, join), title.slice(join + 2)];
    return parts.every((part) => !part.includes(RLO) || (part.startsWith(FSI) && part.endsWith(PDI)));
  };

  it('an override in the FIRST field\'s name, no label, cannot run through the declared words of the second', async () => {
    const titles = await titlesPainted(ranged(`x${RLO}`, 'end'), [{ field: 'end', label: 'End', unit: 's' }]);
    const title = titles.find((t) => t.includes('End'))!;
    expect(title).toBe(`${FSI}x${RLO}${PDI}, End (s)`);
    expect(overrideStaysInItsPart(title)).toBe(true);
  });

  it('an override in the SECOND field\'s name, no label, is held in its own part', async () => {
    const titles = await titlesPainted(ranged('start', `end${RLO}`), [{ field: 'start', label: 'Start', unit: 's' }]);
    const title = titles.find((t) => t.includes('Start'))!;
    expect(title).toBe(`Start (s), ${FSI}end${RLO}${PDI}`);
    expect(overrideStaysInItsPart(title)).toBe(true);
  });

  it('a declared label holding an override is isolated twice over: in its title and as a part of the join', async () => {
    const titles = await titlesPainted(ranged('start', 'end'), [{ field: 'start', label: `Start${RLO}` }]);
    expect(titles.find((t) => t.includes('Start'))).toBe(`${FSI}${FSI}Start${RLO}${PDI}${PDI}, end`);
  });

  it('a ranged title with no labels and no right-to-left letter or control is byte for byte what Vega-Lite prints', async () => {
    const spec = ranged('start', 'end');
    expect(untitledTitles(spec)).toEqual(['height', 'start, end']);
    expect(await titlesPainted(spec)).toEqual(['height', 'start, end']);
  });

  it.each([
    ['one field: its title, not isolated (nothing is joined)', [`x${RLO}`], undefined, `x${RLO}`],
    ['two plain fields: joined as Vega-Lite joins them', ['start', 'end'], undefined, 'start, end'],
    ['two fields, one holding an override: that part isolated', [`x${RLO}`, 'end'], [{ field: 'end', label: 'End', unit: 's' }], `${FSI}x${RLO}${PDI}, End (s)`],
  ])('paramWords: %s', (_name, fields, labels, words) => {
    expect(paramWords(fields, labels as readonly TitledColumn[] | undefined)).toBe(words);
  });
});

describe('titles.ts — the pieces', () => {
  const guide = (channel: string, fields: string[], signal: string) => ({ channel, guide: channel === 'x' || channel === 'y' ? 'axis' : 'legend', fields, signal });
  it.each([
    ['no encoding', {}, [], []],
    ['an encoding that is not a record', { encoding: [] }, [], []],
    ['a channel with no field', { encoding: { x: { value: 3 } } }, [], []],
    ['a field that is not a string', { encoding: { x: { field: { repeat: 'row' } } } }, [], []],
    ['a channel that draws no guide', { encoding: { tooltip: { field: 'mass' }, detail: { field: 'kind' } } }, [], []],
    ['own title on the definition', { encoding: { x: { field: 'mass', title: 'M' } } }, [], []],
    ['own axis title', { encoding: { x: { field: 'mass', axis: { title: 'M' } } } }, [], []],
    ['own legend title, null', { encoding: { color: { field: 'kind', legend: { title: null } } } }, [], []],
    ['no axis drawn (axis: null)', { encoding: { y: { field: 'height', axis: null } } }, [], []],
    ['no legend drawn (legend: null)', { encoding: { color: { field: 'kind', legend: null } } }, [], []],
    ['an axis object without a title', { encoding: { x: { field: 'mass', axis: { grid: false } } } }, [guide('x', ['mass'], 'vzf_title_0')], [{ fields: ['mass'], param: 'vzf_title_0' }]],
    ['two channels on one field share one param', { encoding: { color: { field: 'kind' }, shape: { field: 'kind' } } }, [guide('color', ['kind'], 'vzf_title_0'), guide('shape', ['kind'], 'vzf_title_0')], [{ fields: ['kind'], param: 'vzf_title_0' }]],
    ['a ranged bar: both fields', { mark: 'bar', encoding: { x: { field: 'a' }, x2: { field: 'b' } } }, [guide('x', ['a', 'b'], 'vzf_title_0')], [{ fields: ['a', 'b'], param: 'vzf_title_0' }]],
    ['a ranged bar as a mark object', { mark: { type: 'rule' }, encoding: { y: { field: 'a' }, y2: { field: 'b' } } }, [guide('y', ['a', 'b'], 'vzf_title_0')], [{ fields: ['a', 'b'], param: 'vzf_title_0' }]],
    ['a ranged bar on one field: the field once', { mark: 'bar', encoding: { x: { field: 'a' }, x2: { field: 'a' } } }, [guide('x', ['a'], 'vzf_title_0')], [{ fields: ['a'], param: 'vzf_title_0' }]],
    ['the second channel titled by the spec: the axis is the spec\'s', { mark: 'bar', encoding: { x: { field: 'a' }, x2: { field: 'b', title: 'B' } } }, [], []],
    ['a point drops x2 (Vega-Lite does)', { mark: 'point', encoding: { x: { field: 'a' }, x2: { field: 'b' } } }, [guide('x', ['a'], 'vzf_title_0')], [{ fields: ['a'], param: 'vzf_title_0' }]],
    ['a point keeps x2 over a binned x', { mark: 'point', encoding: { x: { field: 'a', bin: 'binned' }, x2: { field: 'b' } } }, [guide('x', ['a', 'b'], 'vzf_title_0')], [{ fields: ['a', 'b'], param: 'vzf_title_0' }]],
    ['…or a bin object that says binned', { mark: 'tick', encoding: { x: { field: 'a', bin: { binned: true } }, x2: { field: 'b' } } }, [guide('x', ['a', 'b'], 'vzf_title_0')], [{ fields: ['a', 'b'], param: 'vzf_title_0' }]],
    ['a text mark drops x2', { mark: 'text', encoding: { x: { field: 'a', bin: 'binned' }, x2: { field: 'b' } } }, [guide('x', ['a'], 'vzf_title_0')], [{ fields: ['a'], param: 'vzf_title_0' }]],
    ['no mark named: x2 dropped', { mark: { filled: true }, encoding: { x: { field: 'a' }, x2: { field: 'b' } } }, [guide('x', ['a'], 'vzf_title_0')], [{ fields: ['a'], param: 'vzf_title_0' }]],
    ['a ranged x and a plain y on one field: the join is a param of its own', { mark: 'bar', encoding: { x: { field: 'a' }, x2: { field: 'b' }, y: { field: 'a' } } }, [guide('x', ['a', 'b'], 'vzf_title_0'), guide('y', ['a'], 'vzf_title_1')], [{ fields: ['a', 'b'], param: 'vzf_title_0' }, { fields: ['a'], param: 'vzf_title_1' }]],
    ['an x2 with no field', { mark: 'bar', encoding: { x: { field: 'a' }, x2: { datum: 3 } } }, [guide('x', ['a'], 'vzf_title_0')], [{ fields: ['a'], param: 'vzf_title_0' }]],
  ])('titlePlan: %s', (_name, spec, guides, params) => {
    expect(titlePlan(spec)).toEqual({ guides, params });
  });

  it('titles every guide channel, in the table\'s order', () => {
    const encoding = Object.fromEntries([...TITLED_CHANNELS].reverse().map((c) => [c, { field: `f_${c}` }]));
    expect(titlePlan({ encoding }).guides.map((t) => t.channel)).toEqual([...TITLED_CHANNELS]);
  });

  it.each([
    ['plain', 'mass', 'mass'],
    ['an escaped dot is a literal dot', 'a\\.b', 'a.b'],
    ['escaped brackets', 'a\\[0\\]', 'a[0]'],
    ['an escaped backslash', 'a\\\\b', 'a\\b'],
    ['an unescaped dot reaches into a value: no column', 'a.b', undefined],
    ['an index reaches into a value: no column', 'a[0]', undefined],
    ['a path that does not parse: no column', 'a[', undefined],
  ])('fieldNameOf: %s', (_name, field, name) => {
    expect(fieldNameOf(field)).toBe(name);
  });

  it.each([
    ['no labels', 'mass', undefined, 'mass'],
    ['a label for another field', 'mass', [{ field: 'height', label: 'Height' }], 'mass'],
    ['a label and a unit', 'mass', [{ field: 'mass', label: 'Mass', unit: 'kg' }], 'Mass (kg)'],
    ['a label nobody can see: the field string, as Vega-Lite prints it', 'a\\.b', [{ field: 'a.b', label: '\u200b' }], 'a\\.b'],
    ['an escaped dot finds its column', 'a\\.b', [{ field: 'a.b', unit: '%' }], 'a.b (%)'],
    ['a nested path names no column', 'a.b', [{ field: 'a.b', label: 'Ratio' }], 'a.b'],
  ])('titleOf: %s', (_name, field, labels, title) => {
    expect(titleOf(field, labels as readonly TitledColumn[] | undefined)).toBe(title);
  });

  it('withTitleParams leaves a spec with nothing to title as it was, and adds params beside the spec\'s own', () => {
    const plain = { mark: 'circle', encoding: { x: { value: 1 } } };
    expect(withTitleParams(plain, titlePlan(plain))).toEqual(plain);
    const one = { mark: 'circle', encoding: { x: { field: 'mass' } } };
    expect(withTitleParams(one, titlePlan(one))).toEqual({ mark: 'circle', encoding: { x: { field: 'mass', axis: { title: { signal: 'vzf_title_0' } } } }, params: [{ name: 'vzf_title_0', value: 'mass' }] });
    const own = { params: [{ name: 'p' }], encoding: { color: { field: 'kind', legend: { orient: 'top' } } } };
    const withOwn = withTitleParams(own, titlePlan(own));
    expect(withOwn['encoding']).toEqual({ color: { field: 'kind', legend: { orient: 'top', title: { signal: 'vzf_title_0' } } } });
    expect(withOwn['params']).toEqual([{ name: 'p' }, { name: 'vzf_title_0', value: 'kind' }]);
  });
});
