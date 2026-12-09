/**
 * `attention` ON AN ANSWER OF `whats_here`. The overview reader makes its
 * reply first (the parts, `since`, `omitted`, the base it keeps for a later
 * delta); this file adds `attention` to that reply afterwards. So the pointer
 * is read at each answer, is never in a base a `since` is made from, and is
 * never kept by the port: the next call asks the host again.
 *
 * Only an answer carries it (`ok: true`). A refusal is left as it is, and the
 * host is not asked.
 *
 * On a port with `overviewMaxBytes` a reply never grows past the budget: the
 * part is added when the reply still fits with it, else the short `unread:
 * 'over-budget'` form, else nothing.
 */
import type { InteractionSession } from '../../session/index.js';
import { fitReply } from '../overviewBudget/wire.js';
import { readAttention, unread, type VizAttentionReader } from './read.js';

type Reply = Record<string, unknown>;

/** The step that adds `attention` to one reply of `whats_here`. The reader is refused here when it is not a function. */
export function attentionOn(session: InteractionSession, reader: VizAttentionReader, maxBytes?: number): (reply: Reply) => Reply {
  if (typeof reader !== 'function') throw new TypeError('attention must be a function that answers { hover?: { table, ids, partly? } } or undefined');
  return (reply) => {
    if (reply['ok'] !== true) return reply;
    const attention = readAttention(reader, () => session.tablesAt());
    if (maxBytes === undefined) return { ...reply, attention };
    return fitReply({ ...reply, attention }, maxBytes) ?? fitReply({ ...reply, attention: unread('over-budget') }, maxBytes) ?? reply;
  };
}
