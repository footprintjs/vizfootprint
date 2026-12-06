import { isEmissionKind } from '../../types.js';
import type { LayerFacts } from '../types.js';

/**
 * LAW 4, AS FAR AS A VALUE CAN SAY IT: is every field of `facts` present and of
 * its type? The frame reads each field without asking (a missing `pad` refuses
 * the whole frame, a stray emission kind reaches the host's hello), so the
 * check says each wrong field in words, by its name.
 */

const SCALES = new Set(['quantitative', 'temporal', 'categorical']);
const SIDES = new Set(['either', 'first', 'none']);
const FLAGS = ['countY', 'brush', 'point', 'highlight', 'legendInBox', 'dateText'] as const;
const REFUSALS = ['onBand', 'logY', 'sharedBand'] as const;

const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isList = (value: unknown, each: (one: unknown) => boolean): boolean => Array.isArray(value) && value.every(each);

/** A value an axis can read: a finite number, or text (a category, a date). */
const isAxisValue = (value: unknown): boolean => (typeof value === 'number' && Number.isFinite(value)) || isText(value);

/** What is wrong with `facts.extent`, if anything: a list of marks, each naming only values an axis can read. */
function extentProblems(extent: unknown): string[] {
  if (extent === undefined) return [];
  if (!Array.isArray(extent)) return ['facts.extent is not a list of marks'];
  return extent.flatMap((mark: unknown, i) => {
    if (!isObject(mark)) return [`facts.extent[${String(i)}] is not a mark`];
    return (['x', 'y'] as const).flatMap((axis) => {
      const values = mark[axis];
      if (values === undefined) return [];
      return isList(values, isAxisValue) ? [] : [`facts.extent[${String(i)}].${axis} holds a value no axis reads (a finite number or text)`];
    });
  });
}

/** Every field of `facts` that is missing or not of its type, in words; empty when the facts are whole. */
export function factsProblems(facts: unknown): string[] {
  if (!isObject(facts)) return ['facts gave no object'];
  const f = facts as Partial<Record<keyof LayerFacts, unknown>>;
  const problems: string[] = [];
  if (!isObject(f.channels) || !isText(f.channels['x']) || !isText(f.channels['y'])) problems.push('facts.channels does not name a channel for x and for y');
  if (!(f.x === 'band' || f.x === 'column' || (isObject(f.x) && isText(f.x['run'])))) problems.push('facts.x is not "band", "column" or { run: a sentence }');
  for (const flag of FLAGS) if (typeof f[flag] !== 'boolean') problems.push(`facts.${flag} is not true or false`);
  const pad = f.pad;
  if (!isObject(pad) || !['l', 'r', 't', 'b'].every((edge) => typeof pad[edge] === 'number' && Number.isFinite(pad[edge]) && (pad[edge] as number) >= 0)) {
    problems.push('facts.pad is not four margins (l, r, t, b) of zero or more');
  }
  if (!isList(f.emissionKinds, (kind) => typeof kind === 'string' && isEmissionKind(kind))) problems.push('facts.emissionKinds holds a kind the protocol does not declare');
  if (typeof f.ySide !== 'string' || !SIDES.has(f.ySide)) problems.push('facts.ySide is not "either", "first" or "none"');
  if (!isList(f.brushScales, (scale) => typeof scale === 'string' && SCALES.has(scale))) problems.push('facts.brushScales holds a scale that is not "quantitative", "temporal" or "categorical"');
  if (!isList(f.zeroGuideChannels, isText)) problems.push('facts.zeroGuideChannels is not a list of channels');
  const refusals = f.refusals;
  if (!isObject(refusals) || !REFUSALS.every((key) => refusals[key] === undefined || typeof refusals[key] === 'function')) problems.push('facts.refusals is not an object of sentence functions');
  return [...problems, ...extentProblems(f.extent)];
}

/** What a mark can do, out of its facts: the four answers the frame's hello is built from at mount, before any row. */
export function capabilitiesOf(facts: LayerFacts): string {
  return JSON.stringify({ brush: facts.brush, point: facts.point, highlight: facts.highlight, emissionKinds: [...facts.emissionKinds].sort() });
}

/** Facts as data, to compare two answers: every field but the sentence functions, which are compared by which are present. */
export function factsAsData(facts: LayerFacts): string {
  return JSON.stringify({ ...facts, refusals: Object.keys(facts.refusals).sort() });
}
