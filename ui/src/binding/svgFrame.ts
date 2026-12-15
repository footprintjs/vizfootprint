import { available, invalidRows, validateElements, type MarkFrame } from '../contract/locate.js';
import { painted } from './paint.js';
import type { BoundDescription } from './types.js';

/** Apply the screen reader's visibility and uniqueness checks before publishing counts. */
export function visibleFrame(frame: MarkFrame | undefined) {
  if (!frame || typeof frame.marks === 'string' || !available(frame.element)) return;
  const { element, marks, omitted } = frame;
  if (invalidRows(marks) || validateElements(element, marks) || marks.some(mark => !painted(mark.element))) return;
  return { element, marks, omitted };
}

/** Preserve the host's own details descriptor without evaluating getters to copy it. */
export function counted(input: BoundDescription, marks: number, omitted: number): BoundDescription {
  return Object.create(null, {
    ...Object.getOwnPropertyDescriptors(input),
    marks: { value: marks, enumerable: true },
    omitted: { value: omitted, enumerable: true },
  });
}
