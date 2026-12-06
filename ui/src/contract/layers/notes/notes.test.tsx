// @vitest-environment jsdom
/**
 * NOTES ON A FRAME: a view's declared notes, drawn by the notes layer above every data layer.
 *
 * | case                                                          | today (4.10.0)                      | after                                                                  |
 * |---------------------------------------------------------------|-------------------------------------|------------------------------------------------------------------------|
 * | a text, an arrow, a region on a number axis                   | no way to draw a note               | drawn above the layers, at the pixel a mark of that value stands at   |
 * | the same on a logarithmic, a date and a band axis             | —                                   | the same: the axis's own scale, or the band's slot                    |
 * | a definition's notes, through buildDashboard → store → frameFor | —                                 | the same notes drawn                                                   |
 * | a category not on the band                                    | —                                   | not drawn; a warning naming the note                                   |
 * | a value outside declared bounds                               | —                                   | not drawn; a warning; the axis stays on its bounds                    |
 * | zero or a negative number on a logarithmic axis               | —                                   | not drawn; a warning                                                   |
 * | a date the axis cannot read; a string on a number axis        | —                                   | not drawn; a warning                                                   |
 * | a negative y on a count axis (drawn from zero)                | —                                   | not drawn; a warning: outside the span the axis is drawn on           |
 * | an axis the frame shares none of                              | —                                   | not drawn; a warning                                                   |
 * | a note past the data on an axis with no declared bounds       | —                                   | the shared scale widens to hold it (law 4); every mark moves with it  |
 * | the notes in words                                            | —                                   | the notes layer's accessible name lists every note (law 3)            |
 * | a press on a note                                             | —                                   | nothing is emitted, nothing hovered; a note takes no pointer          |
 * | no notes, or `notes: []`                                      | the frame's markup                  | byte-identical                                                         |
 * | notes that skipped the def door; a `check` that throws         | —                                   | the notes layer alone is replaced by a sentence; the data still draws |
 * | a data layer called `notes`                                    | —                                   | the notes are not drawn; the sentence says to rename the layer        |
 * | a new state                                                    | —                                   | the notes are redrawn on the new scales, mounted once                 |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent } from '@testing-library/dom';
import { render } from '@testing-library/react';
import { VizFrame, type FrameLayerDraw } from '../../../charts/VizFrame.js';
import { buildDashboard, type DashboardDef, type NoteDecl } from 'vizfootprint/def';
import { createSessionView, sessionSource } from '../../../adapter/sessionView.js';
import { frameFor, type FrameRequest } from '../../../adapter/frame.js';
import {
  emptySelection,
  layeredRenderer,
  RENDERER_PROTOCOL_VERSION,
  type LayeredLayerSpec,
  type LayeredRendererOptions,
  type RendererCallbacks,
  type RenderLayer,
  type ResolvedChannel,
} from '../../index.js';

type Frame = Readonly<Record<string, ResolvedChannel>>;
const callbacks = (): RendererCallbacks => ({ emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() });
const numbers = (domain: readonly [number, number], more: object = {}): ResolvedChannel => ({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain, ...more }) as ResolvedChannel;
const dates = (domain: readonly [string, string]): ResolvedChannel => ({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'temporal', domain }) as ResolvedChannel;
const bands = (domain: readonly string[]): ResolvedChannel => ({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'categorical', domain }) as ResolvedChannel;

/** One axis setting: the data layer that draws marks on it, its spec, its frame, and two of its points (the second is where notes point). */
interface Setting {
  readonly layer: RenderLayer;
  readonly spec: LayeredLayerSpec;
  readonly frame: Frame;
  readonly mark: string;
  readonly a: { readonly x: number | string; readonly y: number };
  readonly b: { readonly x: number | string; readonly y: number };
}
const SETTINGS: Readonly<Record<'linear' | 'log' | 'date' | 'band', Setting>> = {
  linear: {
    layer: { layerId: 'p', table: 't', rows: [{ id: 'a', x: 2, y: 3 }, { id: 'b', x: 8, y: 9 }], encodings: { x: 'x', y: 'y' } },
    spec: { kind: 'point' }, frame: { x: numbers([0, 10]), y: numbers([0, 10]) }, mark: 'circle.vzf-dot', a: { x: 2, y: 3 }, b: { x: 8, y: 9 },
  },
  log: {
    layer: { layerId: 'p', table: 't', rows: [{ id: 'a', x: 10, y: 3 }, { id: 'b', x: 1000, y: 9 }], encodings: { x: 'x', y: 'y' } },
    spec: { kind: 'point' }, frame: { x: numbers([1, 10000], { transform: 'log' }), y: numbers([0, 10]) }, mark: 'circle.vzf-dot', a: { x: 10, y: 3 }, b: { x: 1000, y: 9 },
  },
  date: {
    layer: { layerId: 'l', table: 't', rows: [{ id: 'a', day: '2026-02-01', units: 3 }, { id: 'b', day: '2026-10-01', units: 9 }], encodings: { x: 'day', y: 'units' } },
    spec: { kind: 'line', dots: 'all' }, frame: { x: dates(['2026-01-01', '2026-12-01']), y: numbers([0, 10]) }, mark: 'circle.vzf-line-dot', a: { x: '2026-02-01', y: 3 }, b: { x: '2026-10-01', y: 9 },
  },
  band: {
    layer: { layerId: 'l', table: 't', rows: [{ id: 'a', region: 'North', units: 3 }, { id: 'b', region: 'South', units: 9 }, { id: 'c', region: 'West', units: 5 }], encodings: { x: 'region', y: 'units' } },
    spec: { kind: 'line', dots: 'all' }, frame: { x: bands(['North', 'South', 'West']), y: numbers([0, 10]) }, mark: 'circle.vzf-line-dot', a: { x: 'North', y: 3 }, b: { x: 'South', y: 9 },
  },
};

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((f) => f());
  document.body.innerHTML = '';
});

function mount(options: LayeredRendererOptions, layers: readonly RenderLayer[], frame: Frame | undefined) {
  const el = document.createElement('div');
  document.body.append(el);
  const view = callbacks();
  const bundles = Object.fromEntries(layers.map((l) => [l.layerId, callbacks()]));
  const mounted = layeredRenderer(options).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: view, layers: bundles });
  const push = (next: readonly RenderLayer[], nextFrame: Frame | undefined = frame): void =>
    mounted.update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 400, height: 300 }, layers: next, ...(nextFrame === undefined ? {} : { frame: nextFrame }) });
  push(layers);
  cleanups.push(() => mounted.unmount());
  return { el, view, bundles, push };
}

/** A setting drawn with these notes. */
const drawn = (setting: Setting, notes: readonly NoteDecl[] | undefined, frame: Frame = setting.frame) => mount({ layers: { [setting.layer.layerId]: setting.spec }, ...(notes === undefined ? {} : { notes }) }, [setting.layer], frame);

/** A point in the frame's own pixels: the element's attributes, offset by the box its layer stands in. */
function at(el: Element, x: string, y: string): readonly [number, number] {
  const box = el.closest('.vzf-frame-layer') as HTMLElement;
  return [Number.parseFloat(box.style.left) + Number(el.getAttribute(x)), Number.parseFloat(box.style.top) + Number(el.getAttribute(y))];
}
const near = (a: readonly [number, number], b: readonly [number, number]): void => {
  expect(a[0]).toBeCloseTo(b[0], 1);
  expect(a[1]).toBeCloseTo(b[1], 1);
};
const marks = (el: Element, setting: Setting): Element[] => [...el.querySelectorAll(`[data-layer="${setting.layer.layerId}"] ${setting.mark}`)];
/** The frame's warnings the notes layer said (a data layer says its own, beside them). */
const warnings = (el: Element): string[] => [...el.querySelectorAll('.vzf-frame-warnings li')].map((li) => li.textContent ?? '').filter((text) => text.startsWith('notes — '));
const notesLayerOf = (el: Element): Element | null => el.querySelector('[data-layer="notes"]');

describe('each kind of note on each kind of axis stands where a mark of the same value stands', () => {
  const kinds = Object.keys(SETTINGS) as (keyof typeof SETTINGS)[];

  it.each(kinds)('a text at a mark’s place, on a %s axis', (name) => {
    const setting = SETTINGS[name];
    const { el } = drawn(setting, [{ kind: 'text', at: setting.b, text: 'Peak' }]);
    const words = el.querySelector('[data-layer="notes"] g.vzf-note-text > text')!;
    expect(words.textContent).toBe('Peak');
    near(at(words, 'x', 'y'), at(marks(el, setting)[1]!, 'cx', 'cy'));
  });

  it.each(kinds)('an arrow from one mark to another, on a %s axis', (name) => {
    const setting = SETTINGS[name];
    const { el } = drawn(setting, [{ kind: 'arrow', from: setting.a, to: setting.b, text: 'Rise' }]);
    const line = el.querySelector('g.vzf-note-arrow > line.vzf-note-line')!;
    const [first, second] = marks(el, setting);
    near(at(line, 'x1', 'y1'), at(first!, 'cx', 'cy'));
    near(at(line, 'x2', 'y2'), at(second!, 'cx', 'cy'));
    // the head points at `to`, and the words are centred on the tail, below it, since this arrow points up
    expect(el.querySelector('g.vzf-note-arrow > path.vzf-note-head')!.getAttribute('d')).toMatch(new RegExp(`^M${line.getAttribute('x2')!},${line.getAttribute('y2')!}L`));
    const words = el.querySelector('g.vzf-note-arrow > text')!;
    expect([words.textContent, words.getAttribute('text-anchor'), words.getAttribute('dominant-baseline')]).toEqual(['Rise', 'middle', 'hanging']);
    expect(words.getAttribute('x')).toBe(line.getAttribute('x1'));
    expect(Number(words.getAttribute('y'))).toBeGreaterThan(Number(line.getAttribute('y1')));
  });

  it.each(kinds)('a region over x from one mark to another, across the whole plot, on a %s axis', (name) => {
    const setting = SETTINGS[name];
    const { el } = drawn(setting, [{ kind: 'region', x: [setting.a.x, setting.b.x] as never, label: 'Span' }]);
    const band = el.querySelector('g.vzf-note-region > rect.vzf-note-band')!;
    const [first, second] = marks(el, setting).map((mark) => at(mark, 'cx', 'cy')[0]);
    const [left, width] = [at(band, 'x', 'y')[0], Number(band.getAttribute('width'))];
    if (name === 'band') {
      // a band range covers its slots whole: half a slot either side of the two marks
      const slot = (second! - first!);
      expect(left).toBeCloseTo(first! - slot / 2, 1);
      expect(left + width).toBeCloseTo(second! + slot / 2, 1);
    } else {
      expect(left).toBeCloseTo(first!, 1);
      expect(left + width).toBeCloseTo(second!, 1);
    }
    expect(Number(band.getAttribute('y'))).toBe(0);
    expect(Number(band.getAttribute('height'))).toBe(Number.parseFloat((notesLayerOf(el) as HTMLElement).style.height));
    expect(el.querySelector('g.vzf-note-region > text')!.textContent).toBe('Span');
  });

  it('a region over y spans the plot’s width, from one value to the other', () => {
    const setting = SETTINGS.linear;
    const { el } = drawn(setting, [{ kind: 'region', y: [9, 3], label: 'Range' }]);
    const band = el.querySelector('rect.vzf-note-band')!;
    const [first, second] = marks(el, setting).map((mark) => at(mark, 'cx', 'cy')[1]);
    expect(at(band, 'x', 'y')[1]).toBeCloseTo(second!, 1);
    expect(at(band, 'x', 'y')[1] + Number(band.getAttribute('height'))).toBeCloseTo(first!, 1);
    expect(Number(band.getAttribute('width'))).toBe(Number.parseFloat((notesLayerOf(el) as HTMLElement).style.width));
  });

  it.each([
    ['x only: along the top edge, centred on the value', { x: 8 }, ['middle', 'hanging']],
    ['y only: along the left edge, at the value', { y: 9 }, ['start', 'middle']],
  ])('a text with %s', (_case, place, anchoring) => {
    const setting = SETTINGS.linear;
    const { el } = drawn(setting, [{ kind: 'text', at: place, text: 'Edge' }]);
    const words = el.querySelector('g.vzf-note-text > text')!;
    const mark = at(marks(el, setting)[1]!, 'cx', 'cy');
    const placed = at(words, 'x', 'y');
    if ('x' in place) expect(placed[0]).toBeCloseTo(mark[0], 1);
    else expect(placed[1]).toBeCloseTo(mark[1], 1);
    expect([words.getAttribute('text-anchor'), words.getAttribute('dominant-baseline')]).toEqual(anchoring);
  });

  it('an arrow pointing down keeps its words above its tail', () => {
    const { el } = drawn(SETTINGS.linear, [{ kind: 'arrow', from: { x: 8, y: 9 }, to: { x: 2, y: 3 }, text: 'Fall' }]);
    const [line, words] = [el.querySelector('line.vzf-note-line')!, el.querySelector('g.vzf-note-arrow > text')!];
    expect(words.getAttribute('dominant-baseline')).toBe('auto');
    expect(Number(words.getAttribute('y'))).toBeLessThan(Number(line.getAttribute('y1')));
  });
});

describe('a definition’s notes, through the real path', () => {
  it.each([true, false])('buildDashboard → store → frameFor → the frame draws the notes the definition declared (typed columns: %s)', async (typed) => {
    const rows = [{ day: '2026-02-01', units: 3 }, { day: '2026-10-01', units: 9 }];
    // values the data holds, so the notes stand on the axis whether the column folds as dates (typed) or as text (a band)
    const notes: NoteDecl[] = [{ kind: 'text', at: { x: '2026-10-01', y: 9 }, text: 'Peak' }, { kind: 'region', x: ['2026-02-01', '2026-10-01'], label: 'Year' }];
    const def = {
      data: { sales: { rows, ...(typed ? { columns: { day: { type: 'date' }, units: { type: 'number' } } } : {}) } },
      actors: { v: { actor: 'user', label: 'Sales' } },
      encodings: [{ viewId: 'v', chartKind: 'line', channels: ['x', 'y'], layers: [{ layerId: 'l', table: 'sales', chartKind: 'line', channels: ['x', 'y'], initial: { x: 'day', y: 'units' } }], notes }],
    } as unknown as DashboardDef;
    const dashboard = buildDashboard(def);
    const session = dashboard.createSession({ as: 'user' });
    const store = createSessionView(sessionSource(session), { as: 'user' });
    cleanups.push(() => store.dispose());
    await store.refresh();
    const layer = { layerId: 'l', table: 'sales', chartKind: 'line', rows, encodings: { x: 'day', y: 'units' } };
    const folded = await frameFor(session, { viewId: 'v', columns: store.getState().columns as FrameRequest['columns'], layers: [layer] });
    // the host reads the notes from the definition it built the view from, as it reads the chartKind
    const { el } = mount({ layers: { l: { kind: 'line', dots: 'all' } }, notes: dashboard.def.encodings![0]!.notes! }, [layer], folded);
    expect(warnings(el)).toEqual([]);
    near(at(el.querySelector('g.vzf-note-text > text')!, 'x', 'y'), at(el.querySelectorAll('circle.vzf-line-dot')[1]!, 'cx', 'cy'));
    expect(el.querySelector('g.vzf-note-region > text')!.textContent).toBe('Year');
  });
});

describe('a note the axis cannot place is not drawn, and is said as a warning naming it', () => {
  it.each([
    ['a category not on the band', SETTINGS.band, undefined, { kind: 'text', at: { x: 'East', y: 3 }, text: 'East' }, 'the note "East" (notes[0]) is not drawn: x "East" is not a category on the x axis.'],
    ['a value outside the declared bounds', SETTINGS.linear, { x: numbers([2, 8], { bounds: [0, 100] }), y: numbers([0, 10]) }, { kind: 'text', at: { x: 120, y: 3 }, text: 'Far' }, 'the note "Far" (notes[0]) is not drawn: x 120 is outside the x axis\'s declared bounds [0, 100].'],
    ['zero on a logarithmic axis', SETTINGS.log, undefined, { kind: 'region', x: [0, 10], label: 'Low' }, 'the note "Low" (notes[0]) is not drawn: x 0 cannot be placed on the logarithmic x axis, which has no place for zero or a negative number.'],
    ['a date the axis cannot read', SETTINGS.date, undefined, { kind: 'arrow', from: { x: 'soon', y: 3 }, to: { x: '2026-02-01', y: 3 }, text: 'Later' }, 'the note "Later" (notes[0]) is not drawn: x "soon" is not a date the x axis can read.'],
    ['a number on a date axis', SETTINGS.date, undefined, { kind: 'text', at: { x: 5 }, text: 'Five' }, 'the note "Five" (notes[0]) is not drawn: x 5 is not a date the x axis can read.'],
    ['a string on a number axis', SETTINGS.linear, undefined, { kind: 'text', at: { y: 'high' }, text: 'High' }, 'the note "High" (notes[0]) is not drawn: y "high" is not a number, and the y axis is a number axis.'],
    ['an axis the frame shares none of', SETTINGS.linear, { x: numbers([0, 10]) }, { kind: 'text', at: { x: 2, y: 3 }, text: 'Lost' }, 'the note "Lost" (notes[0]) is not drawn: the frame has no shared y axis to place it on.'],
  ] as const)('%s', (_case, setting, frame, note, sentence) => {
    const kept: NoteDecl = { kind: 'text', at: { x: setting.a.x }, text: 'Kept' };
    const { el } = drawn(setting, [note as NoteDecl, kept], frame ?? setting.frame);
    expect(warnings(el)).toEqual([`notes — ${sentence}`]);
    // the note it cannot place is not drawn; the other note still is
    expect([...el.querySelectorAll('[data-layer="notes"] g.vzf-note')].map((g) => g.getAttribute('data-note'))).toEqual(['1']);
  });

  it('a negative y on a count axis is outside the span the axis is drawn on, which starts at zero', () => {
    const bars: RenderLayer = { layerId: 'b', table: 't', rows: [{ category: 'North', count: 4 }, { category: 'South', count: 8 }], encodings: { category: 'category', y: 'count' } };
    const { el } = mount({ layers: { b: { kind: 'bar' } }, notes: [{ kind: 'text', at: { x: 'South', y: -3 }, text: 'Debt' }] }, [bars], { category: bands(['North', 'South']), y: numbers([4, 8]) });
    expect(warnings(el)).toEqual(['notes — the note "Debt" (notes[0]) is not drawn: y -3 is outside the span the y axis is drawn on [0, 8].']);
  });

  it('a note never makes a stack refusable: a count and a line on one y, with a note below zero, still draw', () => {
    const bars: RenderLayer = { layerId: 'b', table: 't', rows: [{ category: 'North', count: 4 }, { category: 'South', count: 8 }], encodings: { category: 'category', y: 'count' } };
    const line: RenderLayer = { layerId: 'l', table: 't', rows: [{ category: 'North', units: 2 }, { category: 'South', units: 6 }], encodings: { x: 'category', y: 'units' } };
    const { el } = mount({ layers: { b: { kind: 'bar' }, l: { kind: 'line' } }, notes: [{ kind: 'text', at: { x: 'North', y: -3 }, text: 'Low' }] }, [bars, line], { category: bands(['North', 'South']), x: bands(['North', 'South']), y: numbers([2, 8]) });
    expect(el.querySelector('.vzf-chart-refusal')).toBeNull();
    expect(warnings(el)).toEqual(['notes — the note "Low" (notes[0]) is not drawn: y -3 is outside the span the y axis is drawn on [0, 8].']);
  });

  it('a note the axis cannot place does not move the axis, and the marks draw as with no notes', () => {
    const frame = { x: numbers([2, 8], { bounds: [0, 100] }), y: numbers([0, 10]) };
    const plain = drawn(SETTINGS.linear, undefined, frame);
    const noted = drawn(SETTINGS.linear, [{ kind: 'text', at: { x: 120, y: 3 }, text: 'Far' }], frame);
    expect(noted.el.querySelector('[data-layer="p"]')!.outerHTML).toBe(plain.el.querySelector('[data-layer="p"]')!.outerHTML);
  });
});

describe('law 4 — on an axis with no declared bounds, notes widen the shared scale', () => {
  it.each([
    ['a number past the data', SETTINGS.linear, { kind: 'text', at: { x: 20, y: 3 }, text: 'Later' }],
    ['a date past the data', SETTINGS.date, { kind: 'region', x: ['2026-06-01', '2027-06-01'], label: 'Next year' }],
    ['a value on a logarithmic axis', SETTINGS.log, { kind: 'arrow', from: { x: 100000, y: 3 }, to: { x: 1000, y: 9 }, text: 'Far' }],
  ] as const)('%s: the note is drawn inside the plot, and every mark moves with the wider axis', (_case, setting, note) => {
    const plain = drawn(setting, undefined);
    const noted = drawn(setting, [note as NoteDecl]);
    expect(warnings(noted.el)).toEqual([]);
    const box = notesLayerOf(noted.el) as HTMLElement;
    for (const node of noted.el.querySelectorAll('[data-layer="notes"] :is(text, line, rect)')) {
      for (const attribute of ['x', 'x1', 'x2']) {
        const value = node.getAttribute(attribute);
        if (value !== null) expect(Number(value)).toBeLessThanOrEqual(Number.parseFloat(box.style.width));
      }
    }
    expect(at(marks(noted.el, setting)[1]!, 'cx', 'cy')[0]).toBeLessThan(at(marks(plain.el, setting)[1]!, 'cx', 'cy')[0]);
  });

  it('a value inside the data moves nothing', () => {
    const plain = drawn(SETTINGS.linear, undefined);
    const noted = drawn(SETTINGS.linear, [{ kind: 'text', at: { x: 5, y: 5 }, text: 'Inside' }]);
    expect(noted.el.querySelector('[data-layer="p"]')!.outerHTML).toBe(plain.el.querySelector('[data-layer="p"]')!.outerHTML);
  });
});

describe('the notes in words, and no voice', () => {
  it('the notes layer is named by every note, in words (law 3)', () => {
    const { el } = drawn(SETTINGS.date, [
      { kind: 'text', at: { x: '2026-10-01', y: 9 }, text: 'Peak' },
      { kind: 'arrow', from: { x: '2026-06-01', y: 2 }, to: { x: '2026-02-01', y: 3 }, text: 'Start' },
      { kind: 'region', y: [4, 6], label: 'Target' },
    ]);
    expect(el.querySelector('[data-layer="notes"] svg.vzf-layer-mount')!.getAttribute('aria-label')).toBe(
      '3 notes: text "Peak" at x "2026-10-01", y 9; arrow "Start" from x "2026-06-01", y 2 to x "2026-02-01", y 3; region "Target" over y 4 to 6',
    );
  });

  it('a press or a pointer on a note emits nothing and hovers nothing; a note takes no pointer', () => {
    const { el, view, bundles } = drawn(SETTINGS.linear, [{ kind: 'text', at: { x: 8, y: 9 }, text: 'Peak' }, { kind: 'arrow', from: { x: 2, y: 3 }, to: { x: 8, y: 9 }, text: 'Up' }, { kind: 'region', x: [2, 8], label: 'All' }]);
    for (const node of el.querySelectorAll('[data-layer="notes"] g.vzf-note *')) {
      expect(node.getAttribute('style')).toBe('pointer-events: none');
      fireEvent.click(node);
      fireEvent.pointerOver(node);
    }
    for (const voice of [view, ...Object.values(bundles)]) {
      expect(voice.emit).not.toHaveBeenCalled();
      expect(voice.hover).not.toHaveBeenCalled();
    }
  });
});

describe('a frame with no notes draws what it drew before notes existed', () => {
  it.each([
    ['no notes option', undefined],
    ['an empty list', []],
  ] as const)('%s: byte-identical markup', (_case, notes) => {
    const before = drawn(SETTINGS.band, undefined);
    const after = drawn(SETTINGS.band, notes as never);
    expect(after.el.innerHTML).toBe(before.el.innerHTML);
    expect(notesLayerOf(after.el)).toBeNull();
  });
});

describe('the notes layer fails alone, in a sentence; the data layers still draw', () => {
  it.each([
    ['notes that skipped the def door', [{ kind: 'text', at: { x: 2 }, text: ' ' }], 'notes — layer "notes" is not drawn: notes[0].text is required: the note\'s words, with at least one character a reader can see.'],
    ['notes that are not a list', 'Peak', 'notes — layer "notes" is not drawn: notes must be a list of notes.'],
    ['a check that throws', new Proxy([{ kind: 'text', at: { x: 2 }, text: 'x' }], { get: (target, key) => (key === 'flatMap' ? () => { throw new Error('no reading'); } : Reflect.get(target, key)) }), 'notes — layer "notes" is not drawn: the notes adapter\'s check threw "no reading".'],
  ])('%s', (_case, notes, sentence) => {
    const { el } = drawn(SETTINGS.linear, notes as never);
    expect(warnings(el)).toEqual([sentence]);
    expect(el.querySelector('[data-layer="notes"] .vzf-layer-failed')).not.toBeNull();
    expect(marks(el, SETTINGS.linear)).toHaveLength(2);
  });

  it('a data layer called "notes": the notes are not drawn, and the sentence says how to draw them', () => {
    const layer = { ...SETTINGS.linear.layer, layerId: 'notes' };
    const { el } = mount({ layers: { notes: { kind: 'point' } }, notes: [{ kind: 'text', at: { x: 2, y: 3 }, text: 'x' }] }, [layer], SETTINGS.linear.frame);
    expect(warnings(el)).toEqual(['notes — layer "notes" is not drawn: a data layer of this frame is also called "notes" — rename that layer to draw the notes above it.']);
    expect(el.querySelectorAll('g.vzf-note')).toHaveLength(0);
  });
});

describe('a new state', () => {
  it('redraws the notes on the new scales, and warns afresh', () => {
    const setting = SETTINGS.linear;
    const { el, push } = drawn(setting, [{ kind: 'text', at: { x: 8, y: 9 }, text: 'Peak' }]);
    const before = el.querySelector('g.vzf-note-text > text')!.getAttribute('x');
    push([setting.layer], { x: numbers([0, 100], { bounds: [0, 100] }), y: numbers([0, 10]) });
    expect(el.querySelector('g.vzf-note-text > text')!.getAttribute('x')).not.toBe(before);
    near(at(el.querySelector('g.vzf-note-text > text')!, 'x', 'y'), at(marks(el, setting)[1]!, 'cx', 'cy'));
    push([setting.layer], { x: numbers([0, 5], { bounds: [0, 5] }), y: numbers([0, 10]) });
    expect(warnings(el)).toEqual(['notes — the note "Peak" (notes[0]) is not drawn: x 8 is outside the x axis\'s declared bounds [0, 5].']);
  });
});

describe('VizFrame’s overlay, used directly', () => {
  it('is drawn above the layers over the plot box, handed the frame’s domain, or none when the frame has none', () => {
    const seen: FrameLayerDraw[] = [];
    const layer = { layerId: 'a', kind: 'line', render: () => <svg className="drawn" /> };
    const overlay = { layerId: 'over', render: (draw: FrameLayerDraw) => { seen.push(draw); return <svg className="above" />; } };
    const { container } = render(<VizFrame layers={[layer]} overlay={overlay} />);
    const boxes = [...container.querySelectorAll('.vzf-frame-layer')].map((box) => box.getAttribute('data-layer'));
    expect(boxes).toEqual(['a', 'over']);
    expect(container.querySelector('[data-layer="over"] svg.above')).not.toBeNull();
    expect(seen.at(-1)!.domain).toEqual({});
    expect(seen.at(-1)!.axes).toBe(false);
  });
});
