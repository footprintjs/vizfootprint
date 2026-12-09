import { detachEvent, switchEvent } from '../../branches/switchEvent.js';
import type { OriginRestore } from './pathOrigin/restore.js';
import { BranchRefs } from '../../branches/index.js';
import type { CommitRecord } from '../../log/index.js';
import type { Entry } from './types.js';
import { undoPrefix, verifiesUndo } from './undo/proof.js';
import { parseAgentCall } from '../../log/agentCall.js';

function valid(ok: unknown): asserts ok {
  if (!ok) throw new Error('ordered checkpoint is inconsistent');
}

/** Rebuild refs in their original order on a detached store. No live navigation or new acts. */
export function restoreNavigation(rows: readonly Entry[], records: readonly CommitRecord[], nativeUndo = false,
  origins?: OriginRestore) {
  const refs = new BranchRefs();
  const commits = new Set<string>();
  const ids = new Set<string>();
  const witnesses = new Set<string>();
  let head: string | null = null;
  let cursor: string | null = null;
  let offset = 0;
  for (const [position, row] of rows.entries()) {
    valid(typeof row.id === 'string' && !ids.has(row.id));
    ids.add(row.id);
    valid(typeof row.witness === 'string' && row.witness.length === 36 && !witnesses.has(row.witness));
    witnesses.add(row.witness);
    if (row.kind === 'commit') {
      const record = records[offset++];
      valid(record && record.id === row.id);
      const before = row.undo === undefined ? null : refs.currentBranch();
      const tip = before === null ? undefined : refs.tipOf(before);
      const routing = refs.noteCommit(record);
      valid(row.routed === undefined || row.routed === (routing.created ? 'start' : 'advance'));
      if (Object.hasOwn(row, 'undo')) {
        valid(nativeUndo && offset >= 4);
        const preceding = records.slice(offset - 4, offset - 1);
        const prefix = undoPrefix(rows, position, id => preceding.find(item => item.id === id));
        valid(verifiesUndo(row, record, prefix) && before === row.undo?.ref &&
          tip === record.parent && cursor === record.parent && !routing.created && routing.name === before);
      }
      commits.add(record.id);
      head = cursor = record.id;
      continue;
    }
    valid(!Object.hasOwn(row, 'undo') && row.at === cursor);
    switch (row.kind) {
      case 'seek': case 'fork': {
        valid(commits.has(row.to));
        // a seek's caller identity, when the row has one, is a stored identity: strict, and only on a seek
        valid(!Object.hasOwn(row, 'agentCall') || (row.kind === 'seek' && parseAgentCall(row.agentCall).ok));
        const event = refs[detachEvent](row.to);
        if (row.kind === 'seek') origins?.verify(position, row, event, cursor);
        cursor = row.to; break;
      }
      case 'switch-path': {
        const result = refs[switchEvent](row.name);
        valid(result.ok && result.tip === row.to);
        origins?.verify(position, row, result.event, cursor);
        head = cursor = row.to; break;
      }
      case 'new-path':
        valid(commits.has(row.to) && refs.createAt(row.name, row.to).ok);
        head = cursor = row.to; break;
      case 'rename-path': valid(refs.rename(row.from, row.name).ok); break;
      case 'archive': valid(refs.archive(row.name, row.by).ok); break;
      case 'restore': valid(refs.restore(row.name, row.by).ok); break;
      case 'discard':
        valid(commits.has(row.to) && refs.discardTo(row.name, row.to, row.kept, row.by).ok);
        head = cursor = row.to; break;
      case 'refused': case 'bookmark': break;
      default: throw new Error('unknown ordered checkpoint entry');
    }
  }
  valid(offset === records.length);
  return {refs, head, cursor};
}
