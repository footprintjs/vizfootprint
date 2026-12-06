// @vitest-environment jsdom
/**
 * THE NOTES LAYER THROUGH THE PORT WITH NO FRAME AROUND IT: plain DOM, no React.
 *
 * | case                                  | after                                                                |
 * |---------------------------------------|----------------------------------------------------------------------|
 * | mount, update, unmount into a `<g>`   | the notes drawn into it, redrawn, and removed                        |
 * | a note it cannot place                | said through `context.report`, never drawn inside the `<g>`          |
 * | its facts                             | no channel bound, no capability, no emission; each note's coordinates as one `extent` mark |
 * | words that would run past an edge     | anchored at their other end, or set on their other side (frame anchor) |
 * | words no anchor holds, within the plot | moved inside the plot, said nowhere: nothing is cut                  |
 * | words wider or taller than the plot   | drawn cut at its edge, and said through `context.report`              |
 * | more than MAX_NOTES notes             | `check` refuses in the def door's words, with the count; never cut short |
 */
import { describe, expect, it, vi } from 'vitest';
import { MAX_NOTES, type NoteDecl } from 'vizfootprint/def';
import type { MarkDraw } from '../../markDraw.js';
import type { ResolvedChannel } from '../../types.js';
import { emptySelection } from '../../selection.js';
import { notesLayer } from './adapter.js';

const NOTES: readonly NoteDecl[] = [
  { kind: 'text', at: { x: 5, y: 5 }, text: 'Middle' },
  { kind: 'arrow', from: { x: 1, y: 1 }, to: { x: 20, y: 2 }, text: 'Off' },
  { kind: 'region', x: [2, 4], label: 'Early' },
];
const axis = (domain: readonly [number, number]): ResolvedChannel => ({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain }) as ResolvedChannel;
const draw = (span: readonly [number, number], height = 50): MarkDraw => ({
  viewId: 'v', rows: [], encodings: {}, selection: emptySelection('v'), width: 100, height, hover: null,
  callbacks: { emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() },
  domain: { x: span, y: [0, 10] }, axes: false, frame: { x: axis(span), y: axis([0, 10]) },
});

describe('the notes adapter, mounted with no React around it', () => {
  it('draws into the <g>, reports what it cannot place, redraws on update, and leaves the <g> empty on unmount', () => {
    const checked = notesLayer.check({ kind: 'notes', notes: NOTES } as never);
    if (!('spec' in checked)) throw new Error(checked.refused);
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const report = vi.fn();
    const layer = notesLayer.mount(g, draw([0, 10]), checked.spec, { report });
    expect([...g.children].map((child) => child.getAttribute('class'))).toEqual(['vzf-chart-note vzf-chart-note-text', 'vzf-chart-note vzf-chart-note-region']);
    expect(report).toHaveBeenLastCalledWith(['the note "Off" (notes[1]) is not drawn: x 20 is outside the span the x axis is drawn on [0, 10].']);
    // the frame widens its axis to hold the notes; mounted alone, the host hands the wider span
    layer.update(draw([0, 20]));
    expect(g.children).toHaveLength(3);
    expect(report).toHaveBeenLastCalledWith([]);
    layer.unmount();
    expect(g.children).toHaveLength(0);
  });

  it('binds no channel, claims nothing, emits nothing, and declares the coordinates of each note as one mark', () => {
    const facts = notesLayer.facts({ notes: NOTES }, [], {});
    expect([facts.brush, facts.point, facts.highlight, facts.emissionKinds, facts.ySide]).toEqual([false, false, false, [], 'none']);
    expect(facts.pad).toEqual({ l: 0, r: 0, t: 0, b: 0 });
    expect(facts.extent).toEqual([{ x: [5], y: [5] }, { x: [1, 20], y: [1, 2] }, { x: [2, 4] }]);
    expect(notesLayer.facts({ notes: [{ kind: 'text', at: { y: 3 }, text: 'Low' }, { kind: 'region', y: [1, 2], label: 'Band' }] }, [], {}).extent).toEqual([{ y: [3] }, { y: [1, 2] }]);
  });

  it('refuses a list longer than MAX_NOTES in the def door\'s words, with its count, and takes exactly MAX_NOTES', () => {
    const many = (n: number): NoteDecl[] => Array.from({ length: n }, (_, i) => ({ kind: 'text', at: { x: i }, text: `Note ${String(i)}` }));
    expect(notesLayer.check({ kind: 'notes', notes: many(MAX_NOTES) } as never)).toHaveProperty('spec');
    expect(notesLayer.check({ kind: 'notes', notes: many(MAX_NOTES + 1) } as never)).toEqual({
      refused: `notes holds ${String(MAX_NOTES + 1)} notes, and a view takes at most ${String(MAX_NOTES)} — notes are a figure's words for a reader, and a longer list is data: draw it as a layer from a table.`,
    });
  });

  it.each([
    ['a text at the right edge: anchored at its end', { kind: 'text', at: { x: 10, y: 5 }, text: 'Peak' }, 50, ['100', '25', 'end', 'middle']],
    ['a text at the left edge: anchored at its start', { kind: 'text', at: { x: 0, y: 5 }, text: 'Peak' }, 50, ['0', '25', 'start', 'middle']],
    ['a text at the top edge: hung below it', { kind: 'text', at: { x: 5, y: 10 }, text: 'Top' }, 50, ['50', '0', 'middle', 'hanging']],
    ['a text at the bottom edge: set above it', { kind: 'text', at: { x: 5, y: 0 }, text: 'Low' }, 50, ['50', '50', 'middle', 'auto']],
    ['an arrow pointing down from the top: its words below the tail', { kind: 'arrow', from: { x: 5, y: 10 }, to: { x: 8, y: 3 }, text: 'Down' }, 50, ['50', '4', 'middle', 'hanging']],
    ['an arrow pointing up from the bottom: its words above the tail', { kind: 'arrow', from: { x: 5, y: 0 }, to: { x: 8, y: 7 }, text: 'Up' }, 50, ['50', '46', 'middle', 'auto']],
    ['a region at the right edge: its label at the band\'s end', { kind: 'region', x: [8, 10], label: 'Late' }, 50, ['96', '4', 'end', 'hanging']],
    ['a region at the bottom edge: its label at the band\'s top', { kind: 'region', y: [0, 2], label: 'Low' }, 50, ['4', '46', 'start', 'auto']],
    ['words no anchor holds, within the plot: moved inside', { kind: 'text', at: { y: 5 }, text: 'Fourteen chars' }, 50, ['2', '25', 'start', 'middle']],
  ] as const)('keeps the words inside the plot — %s', (_case, note, height, [x, y, anchor, baseline]) => {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const report = vi.fn();
    notesLayer.mount(g, draw([0, 10], height), { notes: [note as NoteDecl] }, { report });
    const words = g.querySelector('text')!;
    expect([words.getAttribute('x'), words.getAttribute('y'), words.getAttribute('text-anchor'), words.getAttribute('dominant-baseline')]).toEqual([x, y, anchor, baseline]);
    expect(report).toHaveBeenLastCalledWith([]);
  });

  it.each([
    ['wider', { kind: 'text', at: { x: 5, y: 5 }, text: 'Twenty characters!!!' }, 50],
    ['taller', { kind: 'text', at: { x: 5, y: 5 }, text: 'Peak' }, 10],
  ] as const)('words %s than the plot are drawn cut at its edge, and said', (cut, note, height) => {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const report = vi.fn();
    notesLayer.mount(g, draw([0, 10], height), { notes: [note as NoteDecl] }, { report });
    expect(g.querySelectorAll('g.vzf-chart-note text')).toHaveLength(1);
    expect(report).toHaveBeenLastCalledWith([`the note "${note.text}" (notes[0]) is cut at the plot's edge: its words are ${cut} than the plot.`]);
  });
});
