import { attempt } from '../failure.js';
import { unboundChannel } from '../framed.js';
import type { LayerAdapter, LayerFacts } from '../types.js';
import { capabilitiesOf, factsAsData, factsProblems } from './facts.js';
import { nextRowsOf } from './observe.js';
import type { LayerConformanceCase } from './types.js';

/**
 * WHAT THE ADAPTER ANSWERS, ASKED DIRECTLY, outside any frame: its `check`,
 * its `facts` (with the rows, again, and with no rows, as the frame asks at
 * mount) and its `describe` (with the rows, again, and with the next rows).
 * Each call is made through the frame's own `attempt`, so a throw is the
 * frame's sentence and never escapes.
 */
export interface Preflight {
  /** The sentences of every hook that threw. */
  readonly threw: readonly string[];
  /** What is wrong with its facts, in words (law 4). */
  readonly facts: readonly string[];
  /** What is wrong with its words, in words (law 3). */
  readonly words: readonly string[];
  /** Whether the frame refuses the layer for a fact or for its words: that law's step owns the refusal. */
  readonly refusedFor?: 'facts' | 'words';
  /** Its description of the rows, and of the next rows (absent when `describe` threw or `check` refused). */
  readonly descriptions?: readonly [unknown, unknown];
  /** Its facts for the rows, when they are whole. */
  readonly answer?: LayerFacts;
  /** The emission kinds its facts for the rows declare, whole or not: what law 1 holds a click to. */
  readonly declared: readonly string[];
}

const isWords = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

export function preflight(adapter: LayerAdapter, c: LayerConformanceCase): Preflight {
  const { kind } = adapter;
  const id = c.name;
  const threw: string[] = [];
  const ask = <T>(hook: 'check' | 'facts' | 'describe', call: () => T): { readonly value: T } | undefined => {
    const answer = attempt(id, kind, hook, call);
    if ('failed' in answer) {
      if (!threw.includes(answer.failed)) threw.push(answer.failed);
      return undefined;
    }
    return answer;
  };
  const checked = ask('check', () => adapter.check(c.spec));
  if (checked === undefined || 'refused' in checked.value) return { threw, facts: [], words: [], declared: [] };
  const { spec } = checked.value;
  const next = nextRowsOf(c);

  // what the frame refuses the layer for (a fact missing or mistyped, a channel it does not bind), then what it does not
  const facts: string[] = [];
  let refusable = false;
  const answer = ask('facts', () => adapter.facts(spec, c.rows, c.encodings));
  const again = ask('facts', () => adapter.facts(spec, c.rows, c.encodings));
  const bare = ask('facts', () => adapter.facts(spec, [], {}));
  let whole: LayerFacts | undefined;
  if (answer !== undefined) {
    facts.push(...factsProblems(answer.value));
    const channel = facts.length === 0 ? unboundChannel(answer.value, { layerId: id, table: id, rows: c.rows, encodings: c.encodings }) : undefined;
    if (channel !== undefined) facts.push(channel.replace(/\.$/, ''));
    refusable = facts.length > 0;
    if (!refusable) {
      whole = answer.value;
      if (again !== undefined && factsProblems(again.value).length === 0 && factsAsData(again.value) !== factsAsData(whole)) facts.push('facts gave two different answers for the same layer — answer from the spec, rows and bindings alone');
      if (bare !== undefined && (factsProblems(bare.value).length > 0 || capabilitiesOf(bare.value) !== capabilitiesOf(whole))) {
        facts.push('facts asked with no rows (as the frame asks at mount) claim other capabilities than with its rows — what a mark can do must not depend on its rows');
      }
    }
  }

  const words: string[] = [];
  const first = ask('describe', () => adapter.describe(spec, c.rows, c.encodings));
  const repeat = ask('describe', () => adapter.describe(spec, c.rows, c.encodings));
  const later = ask('describe', () => adapter.describe(spec, next, c.encodings));
  if (first !== undefined) {
    if (!isWords(first.value)) words.push('describe gives no words — the frame refuses a layer with no sentence for a reader who cannot see it');
    else {
      if (repeat !== undefined && repeat.value !== first.value) words.push(`describe gave two different answers for the same layer ("${first.value}", then "${String(repeat.value)}")`);
      const missing = (c.words ?? []).filter((word) => !first.value.includes(word));
      if (missing.length > 0) words.push(`its description "${first.value}" does not say ${missing.map((word) => `"${word}"`).join(', ')}`);
    }
  }
  const refusedFor = refusable ? 'facts' : words.length > 0 && !isWords(first?.value) ? 'words' : undefined;
  const kinds: unknown = (answer?.value as { readonly emissionKinds?: unknown } | undefined)?.emissionKinds;
  return {
    threw,
    facts,
    words,
    declared: Array.isArray(kinds) ? kinds.filter((kind): kind is string => typeof kind === 'string') : [],
    ...(refusedFor === undefined ? {} : { refusedFor }),
    ...(first === undefined || later === undefined ? {} : { descriptions: [first.value, later.value] as const }),
    ...(whole === undefined ? {} : { answer: whole }),
  };
}
