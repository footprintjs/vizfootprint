import { quote } from 'vizfootprint/def';
import type { RecordedAct } from './placementOf.js';
import { recordWords } from './recordWords.js';
import { columnLookWords, lookWords, viewLookWords } from './words.js';

export interface StepCount { readonly current: number; readonly total: number }
export interface StepCaption {
  readonly phase: 'showing' | 'refused';
  readonly words: string;
  readonly step?: StepCount;
}

export function stepWords(act: RecordedAct): string {
  if ('looksAt' in act) return act.looksAt.field === undefined ? viewLookWords(act.looksAt.viewId) : columnLookWords(act.looksAt.field);
  if ('look' in act) return lookWords(act.look.field, act.look.value);
  if ('step' in act) return 'Stepping ' + act.step;
  if ('seek' in act) return 'Going to step ' + quote(act.seek);
  if (act.verb === 'navigate' && act.sort) return act.sort.length ? 'Sorting by ' + act.sort.map(k => quote(k.field) + ' ' + k.dir).join(', ') : 'Clearing the sort';
  if (act.verb === 'filter') return recordWords('filter', act.viewId, act.field, act.range) ?? 'Changing the filter on ' + quote(act.field);
  if (act.verb === 'select' && 'field' in act && 'value' in act) return recordWords('select', act.viewId, act.field, act.value) ?? 'Changing the selection on ' + quote(act.field);
  if (act.verb === 'reencode' && 'field' in act) return 'Changing ' + quote(act.channel) + ' to ' + quote(act.field);
  if (act.verb === 'select' && 'field' in act && 'values' in act) {
    if (act.values === null) return 'Clearing the selection on ' + quote(act.field);
    return (act.exclude ? 'Leaving out ' : 'Selecting ') + act.values.length + ' values of ' + quote(act.field);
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
export function createCaptions(draw: ((data: StepCaption | null) => void) | undefined, count?: (act: RecordedAct) => StepCount | undefined) {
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
      current = { phase:'showing', words:stepWords(act), ...(step && { step }) };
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
