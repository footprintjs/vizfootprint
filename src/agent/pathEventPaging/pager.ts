import { pathEventOverview, type PathEventOverviewOwner, type PathEventPrefix } from '../../session/pathEventOverview.js';
import type { InteractionSession } from '../../session/index.js';
import { shapeOverview } from '../overviewReader.js';
import { planPartialOverview } from '../overviewBudget/plan.js';
import type { OverviewRequest } from '../overviewBudget/request.js';
import { fitReply, MIN_OVERVIEW_BYTES, overviewRefusal, utf8 } from '../overviewBudget/wire.js';
import type { OverviewReadGrant } from '../port.js';
import { pathEventGrant } from './grant.js';
import { collectPathRows, inlineTail, pageByteLimit, reservedToken, type PathReference } from './packing.js';
import { pathPageRequest } from './request.js';

type Cut = {
  id: string; prefix: PathEventPrefix; end: number; positions: Map<number, string>;
};
const retain = 4;
const pageRefusal = () => ({ ok: false, reason: 'PATH_EVENTS_UNAVAILABLE' });

export function openPathEventPager(session: InteractionSession, current: (() => OverviewReadGrant | undefined) | undefined,
  limit: number | undefined, actors: boolean) {
  if (!current || limit === undefined || !Number.isSafeInteger(limit) || limit < MIN_OVERVIEW_BYTES ||
      !(pathEventOverview in session)) throw new RangeError('path-event paging requires a budgeted native overview and read grant');
  const owner = session as InteractionSession & PathEventOverviewOwner;
  const cuts = new Map<string, Cut>();
  const tokens = new Map<string, { cut: Cut; from: number }>();
  let disposed = false;

  function clear() {
    cuts.clear();
    tokens.clear();
  }
  const readGrant = pathEventGrant(session, current, clear);

  function getGrant() {
    if (disposed) return undefined;
    const grant = readGrant();
    // The host grant callback may dispose this registration before it returns.
    return disposed ? undefined : grant;
  }

  function token(cut: Cut, from: number, key: string) {
    cut.positions.set(from, key);
    tokens.set(key, { cut, from });
  }

  function publish(cut: Cut, after: string | null) {
    if (cuts.size === retain) {
      const [id, oldest] = cuts.entries().next().value!;
      for (const oldToken of oldest.positions.values()) tokens.delete(oldToken);
      cuts.delete(id);
    }
    cuts.set(cut.id, cut);
    if (after) token(cut, 0, after);
  }

  return {
    async overview(asked: OverviewRequest) {
      const include = asked.of === undefined || asked.of.has('paths');
      const grant = getGrant();
      if (!grant || (include && !grant.paths)) return overviewRefusal();
      const authorized = () => getGrant() === grant;
      try {
        const projection = await owner[pathEventOverview](actors && grant.actors, include, authorized);
        if (!projection || !authorized()) return overviewRefusal();
        const full = shapeOverview(session, projection.overview);
        const prefix = projection.prefix;
        if (!prefix) {
          const reply = planPartialOverview(full, asked, undefined, limit);
          return reply && authorized() ? reply : overviewRefusal();
        }
        if (!prefix.current()) return overviewRefusal();
        const id = crypto.randomUUID();
        const ref: PathReference = { cut: id, eventsTotal: prefix.end, tailFrom: prefix.end,
          after: prefix.end > 0 ? reservedToken : null };
        const base = planPartialOverview(full, asked, undefined, limit, { pathEventsPage: ref });
        if (!base) return overviewRefusal();
        const projected = inlineTail(base, prefix, ref, limit);
        const end = projected.reference.tailFrom;
        const after = end === 0 ? null : crypto.randomUUID();
        const reply = fitReply({ ...projected.reply, pathEventsPage: { ...projected.reference, after } }, limit);
        if (!reply || !authorized() || !prefix.current()) return overviewRefusal();
        publish({ id, prefix, end, positions: new Map() }, after);
        return reply;
      } catch {
        return overviewRefusal();
      }
    },

    pageIfRequested(input: Record<string, unknown>) {
      const request = pathPageRequest(input);
      if (request === undefined) return undefined;
      if (!request) return pageRefusal();
      const grant = getGrant();
      if (!grant?.paths) return pageRefusal();
      const entry = tokens.get(request.after);
      if (!entry || !entry.cut.prefix.current()) return pageRefusal();
      const { cut, from } = entry;
      const authorized = () => getGrant() === grant && tokens.get(request.after) === entry && cut.prefix.current();
      try {
        const shell = (next: string | null) => ({ ok: true, cut: cut.id, from, events: [], next });
        const withNext = utf8(JSON.stringify(shell(reservedToken)));
        const done = utf8(JSON.stringify(shell(null)));
        const { events, next } = collectPathRows(cut.prefix, from, cut.end, 1, request.max,
          (index, rows) => rows + (index === cut.end ? done : withNext) <= pageByteLimit);
        if (!authorized()) return pageRefusal();
        if (events.length === 0) return { ok: false, reason: 'PATH_EVENT_TOO_LARGE' };
        const existing = cut.positions.get(next);
        const continuation = next === cut.end ? null : existing ?? crypto.randomUUID();
        const reply = fitReply({ ...shell(continuation), events }, pageByteLimit);
        if (!reply || !authorized()) return pageRefusal();
        if (continuation && !existing) token(cut, next, continuation);
        return reply;
      } catch {
        return pageRefusal();
      }
    },

    dispose() {
      disposed = true;
      clear();
    },
  };
}
