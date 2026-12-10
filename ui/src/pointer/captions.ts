import { actWords } from 'vizfootprint/session';
import { quote } from 'vizfootprint/def';
import type { RecordedAct } from './placementOf.js';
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
  if (act.verb === 'filter') return actWords({ kind: 'filter', viewId: act.viewId, field: act.field, value: act.range });
  if (act.verb === 'select' && 'field' in act && 'value' in act) return actWords({ kind:'select', viewId: act.viewId, field: act.field, value: act.value });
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

export function createCaptions(draw: ((data: StepCaption | null) => void) | undefined, count?: (act: RecordedAct) => StepCount | undefined) {
  let current: StepCaption | null = null;
  let expiry: ReturnType<typeof setTimeout> | undefined;
  function clear() {
    clearTimeout(expiry);
    if (draw && current && visible.get(draw) === current) {
      visible.delete(draw);
      draw(null);
    }
    current = null;
  }
  function refuse(words: string) {
    if (!draw) return;
    clearTimeout(expiry);
    current = { phase: 'refused', words };
    visible.set(draw, current);
    expiry = setTimeout(clear, 1400);
    draw(current);
  }
  return {
    clear, refuse,
    start(act: RecordedAct) {
      if (!draw) return;
      clearTimeout(expiry);
      const n = count?.(act);
      const step = n && Number.isSafeInteger(n.current) && Number.isSafeInteger(n.total) && n.current > 0 && n.current <= n.total
        ? { current:n.current, total:n.total } : undefined;
      current = { phase:'showing', words:stepWords(act), ...(step && { step }) };
      visible.set(draw, current);
      draw(current);
    },
    finish(result: Record<string, unknown>) {
      const shown = result['shown'] as { status?: string; says?: string } | undefined;
      const reason = result['detail'] ?? shown?.says ?? result['reason'];
      if ((result['ok'] === false || shown?.status === 'declined') && shown?.status !== 'stopped' && shown?.status !== 'overtaken' && typeof reason === 'string') refuse(reason);
      else if (current?.phase === 'showing') clear();
    },
  };
}
