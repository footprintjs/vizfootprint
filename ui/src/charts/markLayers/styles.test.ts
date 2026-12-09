/**
 * What the stylesheet says of a draw in slices.
 *
 * | case             | the stylesheet                                                              |
 * |------------------|-----------------------------------------------------------------------------|
 * | a slice's group  | no rule at all: a slice appears in place, as its marks always did           |
 * | the two notes    | faint mono words that take no press, with no transition and no animation    |
 * | reduced motion   | nothing to remove: the layers add no motion                                 |
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { DRAWING_NOTE_CLASS } from './DrawingNote.js';
import { SLICE_CLASS } from './MarkSlices.js';

const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../styles.css'), 'utf8');

it('gives a slice no look and no motion of its own', () => {
  expect(css).not.toContain(`.${SLICE_CLASS}`);
});

it('draws the two notes as words that take no press and do not move', () => {
  const selector = `:where(.vzf) .${DRAWING_NOTE_CLASS}, :where(.vzf) .vzf-draw-note {`;
  const from = css.indexOf(selector);
  expect(from).toBeGreaterThan(-1);
  const rule = css.slice(from, css.indexOf('}', from));
  expect(rule).toContain('pointer-events: none');
  expect(rule).toContain('fill: var(--vzf-ink-faint)');
  expect(rule).not.toMatch(/transition|animation/);
});
