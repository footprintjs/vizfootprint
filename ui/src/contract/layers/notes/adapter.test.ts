// @vitest-environment jsdom
/**
 * THE NOTES LAYER THROUGH THE PORT WITH NO FRAME AROUND IT: plain DOM, no React.
 *
 * | case                                  | after                                                                |
 * |---------------------------------------|----------------------------------------------------------------------|
 * | mount, update, unmount into a `<g>`   | the notes drawn into it, redrawn, and removed                        |
 * | a note it cannot place                | said through `context.report`, never drawn inside the `<g>`          |
 * | its facts                             | no channel bound, no capability, no emission; its coordinates as `extent` |
 */
import { describe, expect, it, vi } from 'vitest';
import type { NoteDecl } from 'vizfootprint/def';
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
const draw = (span: readonly [number, number]): MarkDraw => ({
  viewId: 'v', rows: [], encodings: {}, selection: emptySelection('v'), width: 100, height: 50, hover: null,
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
    expect([...g.children].map((child) => child.getAttribute('class'))).toEqual(['vzf-note vzf-note-text', 'vzf-note vzf-note-region']);
    expect(report).toHaveBeenLastCalledWith(['the note "Off" (notes[1]) is not drawn: x 20 is outside the span the x axis is drawn on [0, 10].']);
    // the frame widens its axis to hold the notes; mounted alone, the host hands the wider span
    layer.update(draw([0, 20]));
    expect(g.children).toHaveLength(3);
    expect(report).toHaveBeenLastCalledWith([]);
    layer.unmount();
    expect(g.children).toHaveLength(0);
  });

  it('binds no channel, claims nothing, emits nothing, and declares every coordinate it places', () => {
    const facts = notesLayer.facts({ notes: NOTES }, [], {});
    expect([facts.brush, facts.point, facts.highlight, facts.emissionKinds, facts.ySide]).toEqual([false, false, false, [], 'none']);
    expect(facts.pad).toEqual({ l: 0, r: 0, t: 0, b: 0 });
    expect(facts.extent).toEqual({ x: [5, 1, 20, 2, 4], y: [5, 1, 2] });
  });
});
