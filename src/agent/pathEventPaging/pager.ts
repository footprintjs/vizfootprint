import { pathEventOverview, type PathEventOverviewOwner, type PathEventPrefix } from '../../session/pathEventOverview.js';
import type { InteractionSession } from '../../session/index.js';
import { shapeOverview } from '../overviewReader.js';
import { planPartialOverview } from '../overviewBudget/plan.js';
import { refusalSentence, type Cause } from '../overviewBudget/refusal.js';
import type { OverviewAsk } from '../overviewBudget/request.js';
import { fitReply, MIN_OVERVIEW_BYTES, overviewRefusal, utf8, withDetail, type Reply } from '../overviewBudget/wire.js';
import type { OverviewReadGrant } from '../port.js';
import { continuationsPerCut, continuationStore, cutsHeld } from './continuations.js';
import { pathEventGrant } from './grant.js';
import { collectPathRows, inlineTail, pageByteLimit, reservedToken, widestReference, type PathReference } from './packing.js';
import { pathPageCall } from './request.js';

/** A cut copies no event: it keeps the journal's own prefix and where its inline tail starts. */
type Cut = { readonly id: string; readonly prefix: PathEventPrefix; readonly end: number };
const pageRefusal = (reason = 'PATH_EVENTS_UNAVAILABLE'): Reply => ({ ok: false, reason });

/**
 * `overviewTool` is the name this port serves the overview under: a refusal
 * that tells the caller to open a new cut names it.
 *
 * Authority first. Each route reads the grant before it judges the arguments,
 * and a refusal says why only to a caller whose grant still stands when the
 * refusal is made.
 */
export function openPathEventPager(session: InteractionSession, current: (() => OverviewReadGrant | undefined) | undefined,
  limit: number | undefined, actors: boolean, overviewTool: string) {
  if (!current || limit === undefined || !Number.isSafeInteger(limit) || limit < MIN_OVERVIEW_BYTES ||
      !(pathEventOverview in session)) throw new RangeError('path-event paging requires a budgeted native overview and read grant');
  const owner = session as InteractionSession & PathEventOverviewOwner;
  const held = continuationStore<Cut>();
  let disposed = false;
  const readGrant = pathEventGrant(session, current, held.clear);

  function getGrant() {
    if (disposed) return undefined;
    const grant = readGrant();
    // The host grant callback may dispose this registration before it returns.
    return disposed ? undefined : grant;
  }

  const tooSmall: Cause = { why: 'budget', maxBytes: limit };
  const overviewWhy = (cause: Cause) => withDetail(overviewRefusal(), refusalSentence(cause), limit);
  const pageWhy = (cause: Cause, reason?: string) => withDetail(pageRefusal(reason), refusalSentence(cause), pageByteLimit);

  return {
    async overview(ask: OverviewAsk) {
      const grant = getGrant();
      if (!grant) return overviewRefusal();
      const authorized = () => getGrant() === grant;
      const why = (cause: Cause) => authorized() ? overviewWhy(cause) : overviewRefusal();
      const asked = ask();
      if ('refused' in asked) return why(asked.refused);
      const include = asked.of === undefined || asked.of.has('paths');
      if (include && !grant.paths) return overviewRefusal();
      try {
        const projection = await owner[pathEventOverview](actors && grant.actors, include, authorized);
        if (!authorized()) return overviewRefusal();
        if (!projection) return overviewWhy({ why: 'journal' });
        const full = shapeOverview(session, projection.overview);
        const prefix = projection.prefix;
        if (!prefix) {
          const reply = planPartialOverview(full, asked, undefined, limit);
          if (!reply) return why(tooSmall);
          return authorized() ? reply : overviewRefusal();
        }
        if (!prefix.current()) return why({ why: 'journal' });
        const id = crypto.randomUUID();
        const ref: PathReference = { cut: id, eventsTotal: prefix.end, tailFrom: prefix.end,
          after: prefix.end > 0 ? reservedToken : null };
        // Served or refused is decided at the widest reference; a reply that is served is planned with its own.
        const widest = widestReference(id);
        if (!planPartialOverview(full, asked, undefined, limit, { pathEventsPage: widest })) {
          return why({ why: 'budget-reference', maxBytes: limit, reservedBytes: utf8(JSON.stringify(widest)) });
        }
        const base = planPartialOverview(full, asked, undefined, limit, { pathEventsPage: ref });
        /* v8 ignore next -- a reference no wider than the widest one fits wherever that one did. */
        if (!base) return why(tooSmall);
        const projected = inlineTail(base, prefix, ref, limit);
        const end = projected.reference.tailFrom;
        const after = end === 0 ? null : crypto.randomUUID();
        const reply = fitReply({ ...projected.reply, pathEventsPage: { ...projected.reference, after } }, limit);
        if (!authorized()) return overviewRefusal();
        if (!prefix.current()) return overviewWhy({ why: 'journal' });
        /* v8 ignore next -- `inlineTail` sized this reply with a placeholder as long as `after`, so it fits. */
        if (!reply) return overviewWhy(tooSmall);
        const cut = { id, prefix, end };
        held.open(cut);
        if (after) held.hold(cut, 0, after);
        return reply;
      } catch {
        return why({ why: 'failed' });
      }
    },

    pageIfRequested(input: Record<string, unknown>) {
      const ask = pathPageCall(input);
      if (ask === undefined) return undefined;
      const grant = getGrant();
      if (!grant?.paths) return pageRefusal();
      const granted = () => getGrant() === grant;
      const why = (cause: Cause, reason?: string) => granted() ? pageWhy(cause, reason) : pageRefusal();
      const request = ask();
      if ('refused' in request) return why(request.refused);
      const entry = held.at(request.after);
      if (!entry) return why({ why: 'not-held', overview: overviewTool, cuts: cutsHeld, continuations: continuationsPerCut });
      const { cut, from } = entry;
      const stale: Cause = { why: 'stale-cut', overview: overviewTool };
      if (!cut.prefix.current()) return why(stale);
      // Asked again after each read of the caller's cut: the grant first, then the journal.
      const lost = (): Reply | undefined => {
        if (!granted() || held.at(request.after) !== entry) return pageRefusal();
        return cut.prefix.current() ? undefined : pageWhy(stale);
      };
      try {
        const shell = (next: string | null) => ({ ok: true, cut: cut.id, from, events: [], next });
        const withNext = utf8(JSON.stringify(shell(reservedToken)));
        const done = utf8(JSON.stringify(shell(null)));
        const { events, next } = collectPathRows(cut.prefix, from, cut.end, 1, request.max,
          (index, rows) => rows + (index === cut.end ? done : withNext) <= pageByteLimit);
        const lostWhileRead = lost();
        if (lostWhileRead) return lostWhileRead;
        if (events.length === 0) return pageWhy({ why: 'row', index: from, pageBytes: pageByteLimit }, 'PATH_EVENT_TOO_LARGE');
        const existing = held.issuedAt(cut, next);
        const continuation = next === cut.end ? null : existing ?? crypto.randomUUID();
        const reply = fitReply({ ...shell(continuation), events }, pageByteLimit);
        /* v8 ignore next -- `collectPathRows` charged every row against the same shell, so the page fits. */
        if (!reply) return pageWhy({ why: 'failed' });
        const lostWhilePacked = lost();
        if (lostWhilePacked) return lostWhilePacked;
        // This page's continuation and the one it hands out become the two newest of the cut.
        held.renew(cut, from);
        if (existing) held.renew(cut, next);
        else if (continuation) held.hold(cut, next, continuation);
        return reply;
      } catch {
        return why({ why: 'failed' });
      }
    },

    /** What this registration holds now. It does not grow with the number of events. */
    held: held.size,

    dispose() {
      disposed = true;
      held.clear();
    },
  };
}
