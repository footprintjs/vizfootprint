import { quote } from 'vizfootprint/def';
import { numberText } from '../primitives/amount.js';
import type { RecordedAct } from './recordedAct.js';
import { fieldName, rowWords, type FieldWording } from './fieldWording.js';
import { recordWords } from './recordWords.js';
import { columnLookWords, lookWords, viewLookWords, walkWords } from './words.js';

export interface StepCount { readonly current: number; readonly total: number }
export interface StepCaption {
  readonly phase: 'showing' | 'refused';
  readonly words: string;
  readonly step?: StepCount;
}

export interface CaptionOptions {
  /** Default: the pointer's stage. Pass false to hide progress, or render each update (null clears it). */
  readonly captions?: false | ((data: StepCaption | null) => void);
  /** Supply a display label and verified row key for the current act. */
  readonly captionWording?: (act: RecordedAct) => FieldWording | undefined;
  /** Host-owned position in the larger task, sampled once per shown act. */
  readonly stepCount?: (act: RecordedAct) => StepCount | undefined;
}

export function stepWords(act: RecordedAct, wording?: FieldWording): string {
  if ('looksAt' in act) return act.looksAt.field === undefined ? viewLookWords(act.looksAt.viewId) : columnLookWords(fieldName(act.looksAt.field, wording));
  if ('look' in act) return lookWords(fieldName(act.look.field, wording), act.look.value);
  if ('step' in act) return 'Stepping ' + act.step;
  if ('seek' in act) return 'Going to step ' + quote(act.seek);
  if (act.verb === 'navigate' && act.sort) {
    if (!act.sort.length) return 'Clearing the sort';
    const label = act.sort.length === 1 ? wording : undefined;
    return 'Sorting by ' + act.sort.map(k => quote(fieldName(k.field, label)) + ' ' + k.dir).join(', ');
  }
  if (act.verb === 'filter') return recordWords('filter', act.viewId, act.field, act.range, wording) ?? 'Changing the filter on ' + quote(fieldName(act.field, wording));
  if (act.verb === 'select' && 'field' in act && 'value' in act) {
    const rows = rowWords(act.field, [act.value], wording);
    if (rows) return 'Selecting ' + rows;
    return recordWords('select', act.viewId, act.field, act.value, wording) ?? 'Changing the selection on ' + quote(fieldName(act.field, wording));
  }
  if (act.verb === 'select' && 'seed' in act && act.seed !== null) return 'Asking for ' + walkWords(act.seed, act.walk);
  if (act.verb === 'reencode' && 'field' in act) return 'Changing ' + quote(act.channel) + ' to ' + quote(fieldName(act.field, wording));
  if (act.verb === 'select' && 'field' in act && 'values' in act) {
    if (act.values === null) return 'Clearing the selection on ' + quote(fieldName(act.field, wording));
    const subject = rowWords(act.field, act.values, wording) ??
      numberText(act.values.length) + ' values of ' + quote(fieldName(act.field, wording));
    return (act.exclude ? 'Leaving out ' : 'Selecting ') + subject;
  }
  const words = {
    select: 'Changing the selection', annotate: 'Adding a note', link: 'Changing a link',
    describe: 'Updating the description', navigate: 'Changing the view', analyze: 'Running the analysis',
    fork: 'Starting a branch', bookmark: 'Adding a bookmark', reencode: 'Changing the chart fields',
  };
  return words[act.verb];
}

// Multiple ports may use one pointer. A previous refusal's expiry belongs to its own caption.
const visible = new WeakMap<(data: StepCaption | null) => void, StepCaption>();

/** The host's position in its task, or none: a count that throws, or is not `1 ≤ current ≤ total` in whole numbers, claims no step. */
function stepOf(count: ((act: RecordedAct) => StepCount | undefined) | undefined, act: RecordedAct): StepCount | undefined {
  try {
    const n = count?.(act);
    const current = n?.current;
    const total = n?.total;
    return Number.isSafeInteger(current) && Number.isSafeInteger(total) && current! > 0 && current! <= total! ? { current: current!, total: total! } : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The step caption of one port. Every host call here (the renderer and the count) is best effort, as `hover` is: a
 * host's caption code can never change what an act did, or what the port answers about it.
 */
export function createCaptions(
  draw: ((data: StepCaption | null) => void) | undefined,
  count?: (act: RecordedAct) => StepCount | undefined,
  wording?: (act: RecordedAct) => FieldWording | undefined,
) {
  let current: StepCaption | null = null;
  let expiry: ReturnType<typeof setTimeout> | undefined;
  function paint(data: StepCaption | null): void {
    try {
      draw!(data);
    } catch {
      // the caption is the host's to show; its failure is not the act's
    }
  }
  function clear() {
    clearTimeout(expiry);
    if (draw && current && visible.get(draw) === current) {
      visible.delete(draw);
      paint(null);
    }
    current = null;
  }
  function refuse(words: string) {
    if (!draw) return;
    clearTimeout(expiry);
    current = { phase: 'refused', words };
    visible.set(draw, current);
    expiry = setTimeout(clear, 1400);
    paint(current);
  }
  return {
    clear, refuse,
    start(act: RecordedAct) {
      if (!draw) return;
      clearTimeout(expiry);
      const step = stepOf(count, act);
      let words: string;
      try { words = stepWords(act, wording?.(act)); }
      catch { words = stepWords(act); }
      current = { phase:'showing', words, ...(step && { step }) };
      visible.set(draw, current);
      paint(current);
    },
    finish(result: Record<string, unknown>) {
      const shown = result['shown'] as { status?: string; says?: string } | undefined;
      const reason = result['detail'] ?? shown?.says ?? result['reason'];
      if ((result['ok'] === false || shown?.status === 'declined') && shown?.status !== 'stopped' && shown?.status !== 'overtaken' && typeof reason === 'string') refuse(reason);
      else if (current?.phase === 'showing') clear();
    },
  };
}
