import { recordById } from '../../../log/recordIndex.js';
import type { OrderedHistory } from '../journal.js';
import { nativeEntries } from '../nativeEntries.js';
import { undoPrefix, verifiesUndo } from './proof.js';

type Act = NonNullable<ReturnType<OrderedHistory['at']>> & { undoOf?: string };

/** Run only after authorizing all rows and selecting the final unfiltered page. */
export function annotateNativeUndo(history: OrderedHistory, from: number, body: string): string | undefined {
  const rows = nativeEntries.get(history);
  if (!rows) return;
  const page = JSON.parse(body) as { acts: Act[] };
  const lookup = (id: string) => recordById(history.session.log, id);
  let changed = false;
  for (let i = 3; i < page.acts.length; i++) {
    const position = from + i;
    const row = rows[position];
    if (row?.kind !== 'commit' || !row.undo) continue;
    if (!page.acts.slice(i - 3, i + 1).every((act, offset) => act.id === rows[position - 3 + offset]?.id)) continue;
    const record = lookup(row.id);
    if (!record || !verifiesUndo(row, record, undoPrefix(rows, position, lookup))) continue;
    page.acts[i] = { ...page.acts[i]!, undoOf: row.undo.target };
    changed = true;
  }
  return changed ? JSON.stringify(page, null, 1) : undefined;
}
