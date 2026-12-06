import { thrownWords } from '../failure.js';
import type { LayerAdapter } from '../types.js';
import type { LayerConformanceCase } from './types.js';
import { typeWords } from './values.js';

/**
 * THE CHECKER'S TWO INPUTS, READ ONCE AND GUARDED. Every field of the adapter
 * and of each case is read exactly once, inside a guard, into a plain value
 * the rest of the checker uses; a getter that throws, a Proxy, `null` or a
 * field of the wrong type is answered in a sentence, never thrown.
 */

const HOOKS = ['check', 'facts', 'describe', 'mount'] as const;

/** The adapter's kind and hooks, read once; each hook is called on the adapter itself, as the frame would. */
export function readAdapter(given: unknown): { readonly adapter: LayerAdapter } | { readonly refused: string } {
  try {
    if (typeof given !== 'object' || given === null) return { refused: `the adapter is ${typeWords(given)}, not an object with a kind and its hooks` };
    const source = given as Readonly<Record<string, unknown>>;
    const kind = source['kind'];
    const hooks = Object.fromEntries(HOOKS.map((hook) => [hook, source[hook]]));
    const seriesKey = source['seriesKey'];
    if (typeof kind !== 'string' || kind === '') return { refused: 'the adapter names no kind — give the chartKind it draws as text' };
    const missing: string[] = HOOKS.filter((hook) => typeof hooks[hook] !== 'function');
    if (seriesKey !== undefined && typeof seriesKey !== 'function') missing.push('seriesKey');
    if (missing.length > 0) return { refused: `the ${kind} adapter's ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} not a function` };
    const call = (hook: unknown) => (...args: unknown[]): never => Reflect.apply(hook as (...a: unknown[]) => unknown, given, args) as never;
    return {
      adapter: {
        kind,
        check: call(hooks['check']),
        facts: call(hooks['facts']),
        describe: call(hooks['describe']),
        mount: call(hooks['mount']),
        ...(seriesKey === undefined ? {} : { seriesKey: call(seriesKey) }),
      },
    };
  } catch (thrown) {
    return { refused: `reading the adapter threw ${thrownWords(thrown)}` };
  }
}

/** One case, read: the case and how a sentence names it (`"run"`), or how a sentence names it (`[2]`) and why it cannot be checked. */
export type ReadCase = { readonly label: string; readonly c: LayerConformanceCase } | { readonly label: string; readonly refused: string };

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** A list read once into a plain array, or undefined when it is not a list. */
const listOf = (value: unknown): unknown[] | undefined => (Array.isArray(value) ? [...(value as unknown[])] : undefined);

function readCase(given: unknown, index: number): ReadCase {
  let label = `[${String(index)}]`;
  try {
    if (!isObject(given)) return { label, refused: `it is ${typeWords(given)}, not a case` };
    const source = given as Readonly<Record<string, unknown>>;
    const name = source['name'];
    if (typeof name !== 'string' || name === '') return { label, refused: 'its name is not text — name each case' };
    label = `"${name}"`;
    const spec = source['spec'];
    const rows = listOf(source['rows']);
    const encodings = source['encodings'];
    const frame = source['frame'];
    const givenNext = source['nextRows'];
    const nextRows = listOf(givenNext);
    const cannotDraw = source['cannotDraw'];
    const givenWords = source['words'];
    const words = listOf(givenWords);
    const givenHover = source['hover'];
    const problems = [
      ...(isObject(spec) ? [] : ['its spec is not an object']),
      ...(rows === undefined ? ['its rows are not a list'] : []),
      ...(isObject(encodings) ? [] : ['its encodings are not an object']),
      ...(frame === undefined || isObject(frame) ? [] : ['its frame is not an object']),
      ...(givenNext === undefined || nextRows !== undefined ? [] : ['its nextRows are not a list']),
      ...(cannotDraw === undefined || typeof cannotDraw === 'boolean' ? [] : ['its cannotDraw is not true or false']),
      ...(givenWords === undefined || words?.every((word) => typeof word === 'string') === true ? [] : ['its words are not a list of text']),
    ];
    let hover: LayerConformanceCase['hover'];
    if (givenHover !== undefined) {
      const asked = isObject(givenHover) ? (givenHover as Readonly<Record<string, unknown>>) : {};
      const keys = listOf(asked['keys']);
      const { all, some } = { all: asked['all'], some: asked['some'] };
      if (keys?.every((key) => typeof key === 'string') === true && isCount(all) && isCount(some)) hover = { keys: keys as string[], all, some };
      else problems.push('its hover is not { keys: a list of text, all: a count, some: a count }');
    }
    if (problems.length > 0) return { label, refused: problems.join('; ') };
    return {
      label,
      c: {
        name,
        spec: spec as LayerConformanceCase['spec'],
        rows: rows as LayerConformanceCase['rows'],
        encodings: { ...(encodings as LayerConformanceCase['encodings']) },
        ...(frame === undefined ? {} : { frame: frame as NonNullable<LayerConformanceCase['frame']> }),
        ...(nextRows === undefined ? {} : { nextRows: nextRows as NonNullable<LayerConformanceCase['nextRows']> }),
        ...(cannotDraw === true ? { cannotDraw } : {}),
        ...(words === undefined ? {} : { words: words as string[] }),
        ...(hover === undefined ? {} : { hover }),
      },
    };
  } catch (thrown) {
    return { label, refused: `reading it threw ${thrownWords(thrown)}` };
  }
}

/** The cases, read once each; a list that cannot be read is one sentence. */
export function readCases(given: unknown): readonly ReadCase[] | { readonly refused: string } {
  let list: unknown[] | undefined;
  try {
    list = listOf(given);
  } catch (thrown) {
    return { refused: `reading the cases threw ${thrownWords(thrown)}` };
  }
  if (list === undefined) return { refused: `the cases are ${typeWords(given)}, not a list` };
  return list.map(readCase);
}
