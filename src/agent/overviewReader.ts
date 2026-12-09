import { canReadOrigins, projectPathOrigins } from '../session/orderedHistory/pathOrigin/grant.js';
import type { PathsState } from '../session/types.js';
import type { OverviewProjection } from '../session/pathEventOverview.js';
import { acceptsOf } from '../encoding/index.js';
import type { InteractionSession, LayerInfo } from '../session/index.js';
import { answerName } from './answerName.js';
import { basisOf, type AnswerBasis } from './basis.js';
import { asServed, type ServedAnswer } from './servedAnswer.js';
import { PARTS_WITH_MEANINGS, SURFACE_PARTS } from './surfaceParts.js';
import { narrowParts, type OverviewPositionDisclosure } from './narrow.js';
import { countsWanted, withoutCounts } from './overviewCounts.js';
import type { OverviewReadGrant } from './port.js';
import { planOverview, type PendingOverview } from './overviewBudget/plan.js';
import { newPosition } from './overviewBudget/position.js';
import { refusalSentence, type Cause } from './overviewBudget/refusal.js';
import type { OverviewAsk, OverviewRequest } from './overviewBudget/request.js';
import { MIN_OVERVIEW_BYTES, overviewRefusal, withDetail } from './overviewBudget/wire.js';
import type { DeclaredActs } from './declaredActs/table.js';

export const LENS_MEMO_DEPTH = 4;
export type FullOverview = Record<string, unknown> & { asOf: string; basis: AnswerBasis };
const unavailable = () => ({ ok: false, reason: 'READ_POSITION_UNAVAILABLE' });

/**
 * One LAYER, token-lean: the declared facts as the overview states them, with
 * every column's verdict reduced to the NAMES that fit — the same trade
 * `fullAnswer` makes for a view's own `fits`, and made here too because a
 * layer's verdicts are judged over a whole table of its own. A refusal's
 * sentence arrives with the refusal, when the agent tries the binding.
 */
function leanLayer(layer: LayerInfo): Record<string, unknown> {
  const { fits, ...declared } = layer;
  return { ...declared, ...(fits === undefined ? {} : { accepts: acceptsOf(fits) }) };
}

/**
 * The WHOLE answer, before any narrowing: what the session decided, plus the answer's own stamp.
 * The agent is the reader `views[].rowCount` and `activeSelections[].keeps` are for, so this door
 * asks for both — the selection counts only when the reply can carry them (`./overviewCounts.ts`).
 */
async function fullAnswer(session: InteractionSession, actors: boolean, of: ReadonlySet<string> | undefined, acts?: DeclaredActs): Promise<FullOverview> {
  return shapeOverview(session, await session.overview({
    ...(actors ? { selectionActors: true } : {}), rowCounts: true, ...(countsWanted(of) ? { selectionCounts: true } : {}),
  }), acts);
}

export function shapeOverview(session: InteractionSession, o: OverviewProjection, acts?: DeclaredActs): FullOverview {
  // `effective.bindings` already rides as `effectiveEncodings`; per view only what FOLLOWS and what was REFUSED stay
  return {
    ok: true,
    ...o,
    views: o.views.map(({ fits, effective, ...view }) => ({
      ...view,
      // a LAYER's verdicts are reduced the same way the view's are, for the same reason
      // — the spread keeps `layers` where it was, so only the value changes
      ...(view.layers === undefined ? {} : { layers: view.layers.map(leanLayer) }),
      ...(fits === undefined ? {} : { accepts: acceptsOf(fits) }),
      ...(effective === undefined ? {} : { effective: { followed: effective.followed, refused: effective.refused } }),
    })),
    // policy as data: what a reader may keep, and for how long (byte-stable, so a delta pays nothing for it)
    parts: acts === undefined ? SURFACE_PARTS : PARTS_WITH_MEANINGS,
    // the app's meaning of each act, the last part (`./declaredActs/README.md`): only on a port given `meanings`
    ...(acts === undefined ? {} : { meanings: acts.meaningsOf(o.views) }),
    // and what all of it was true as of — never omitted, because narrowing is when it matters most
    basis: basisOf({ asOf: o.asOf, revision: session.revision, session: session.id, sources: o.sources }),
  };
}


function withOrigins(full: FullOverview, grant: OverviewReadGrant['pathEventOrigins']): FullOverview {
  return { ...full, paths: projectPathOrigins(full.paths as PathsState, grant) };
}

class OverviewMemo {
  // Default readers key by offer stamp. A null value means that stamp described two answers.
  // Opt-in readers key only by the opaque positions issued to this registration.
  private readonly entries = new Map<string, string | null>();
  // Ordinary readers: the positions whose held answer was built without the selection counts (`./overviewCounts.ts`).
  private readonly uncounted = new Set<string>();

  constructor(readonly exact: boolean, readonly selectionActors: boolean) {}

  fork(): OverviewMemo {
    const next = new OverviewMemo(this.exact, this.selectionActors);
    // only an exact reader forks, and only an ordinary one keeps answers without the counts: `uncounted` is empty here
    for (const [key, bytes] of this.entries) next.entries.set(key, bytes);
    return next;
  }

  private insert(key: string, bytes: string): void {
    if (this.entries.size === LENS_MEMO_DEPTH) {
      const oldest = this.entries.keys().next().value!;
      this.entries.delete(oldest);
      this.uncounted.delete(oldest);
    }
    this.entries.set(key, bytes);
  }

  private existingPosition(snapshot: string): string | undefined {
    for (const [position, held] of this.entries) {
      if (held === snapshot) return position;
    }
    return undefined;
  }

  /**
   * The planned reply, or why there is none. The planner refuses a request
   * only when no reply to it fits the budget, with `since` or without it
   * (`./overviewBudget/plan.ts`), so a refusal always has that cause.
   */
  prepareBudgeted(raw: FullOverview, asked: OverviewRequest, maxBytes: number): PendingOverview | { readonly refused: Cause } {
    const { full, bytes: snapshot } = asServed(raw);
    const held = asked.since === undefined ? undefined : this.entries.get(asked.since);
    const prior = typeof held === 'string' ? JSON.parse(held) as FullOverview : undefined;
    const planned = planOverview(full, snapshot, asked, prior,
      () => this.existingPosition(snapshot) ?? newPosition(), maxBytes);
    return planned ?? { refused: { why: 'budget', maxBytes } };
  }

  publishPosition(position: PendingOverview['position']): void {
    if (position && !this.entries.has(position.key)) this.insert(position.key, position.snapshot);
  }

  private remember({ full, bytes }: ServedAnswer<FullOverview>, complete: boolean, counted: boolean): AnswerBasis {
    if (this.exact && !complete) return full.basis;
    if (this.exact) {
      const existing = this.existingPosition(bytes);
      if (existing) return { ...full.basis, readPosition: existing };
      const position = newPosition();
      this.insert(position, bytes);
      return { ...full.basis, readPosition: position };
    }
    const key = full.asOf;
    const prior = this.entries.get(key);
    if (prior === undefined) {
      this.insert(key, bytes);
      if (!counted) this.uncounted.add(key);
    } else if (prior !== null && prior !== bytes) {
      // two answers at one position that differ only in the selection counts are one answer: the counted one is kept
      const priorCounted = !this.uncounted.has(key);
      if (priorCounted === counted || withoutCounts(prior) !== withoutCounts(bytes)) {
        this.entries.set(key, null);
        this.uncounted.delete(key);
      } else if (counted) {
        this.entries.set(key, bytes);
        this.uncounted.delete(key);
      }
    }
    return full.basis;
  }

  /** The reply, built from the JSON value of the whole answer (`./servedAnswer.ts`): what it names is what it serves. */
  serve(served: ServedAnswer<FullOverview>, asked: OverviewRequest): Record<string, unknown> {
    const { full } = served;
    let previous: Record<string, unknown> | undefined;
    let since: OverviewPositionDisclosure | undefined;
    if (asked.since !== undefined) {
      const requested = asked.since;
      const held = this.entries.get(requested);
      if (typeof held === 'string') {
        const base = JSON.parse(held) as Record<string, unknown>;
        previous = base;
        since = { requested, served: 'delta', madeFrom: answerName(base) };
      } else if (this.exact && asked.of !== undefined) {
        since = {
          requested, served: 'partial', reason: 'not-held',
          detail: 'The requested position is unavailable. This reply contains only the requested parts. To establish a complete baseline, omit `of`.',
        };
      } else {
        const detail = held === null
          ? `position ${requested} named more than one answer in this session — the data or a record beside the log moved while the cursor did not — so a delta from it cannot be proven; what follows is the whole answer`
          : `no answer served at position ${requested} is still held — this port remembers the last ${LENS_MEMO_DEPTH} positions it answered at, so what follows is the whole answer`;
        since = { requested, served: 'full', reason: 'not-held', detail };
      }
    }
    const basis = this.remember(served, asked.of === undefined, countsWanted(asked.of));
    const { parts, omitted } = narrowParts(full, { wanted: asked.of, previous });
    return { ok: true, ...parts, basis, ...(since && { since }), ...(omitted.length > 0 && { omitted }) };
  }
}

/** The host supplies one live grant per reader registration. Changing the grant discards the entire registration cache. */
function scopedMemo(session: InteractionSession, current: () => OverviewReadGrant | undefined, allowActors: boolean, origins: boolean, needsSizes = false) {
  let live: { grant: OverviewReadGrant; reader: string; revision: string; origins: OverviewReadGrant['pathEventOrigins']; memo: OverviewMemo } | undefined;
  return () => {
    try {
      const grant = current();
      if (grant?.session === session && (!needsSizes || grant.overviewPartSizes === true)) {
        const { reader, revision } = grant;
        const token = origins ? grant.pathEventOrigins : undefined;
        if (typeof reader === 'string' && reader.length > 0 && typeof revision === 'string' && revision.length > 0) {
          const actors = allowActors && grant.selectionActors === true;
          if (!live || grant !== live.grant || reader !== live.reader || revision !== live.revision || actors !== live.memo.selectionActors || live.origins !== token) {
            live = { grant, reader, revision, origins: token, memo: new OverviewMemo(true, actors) };
          }
          return live;
        }
      }
    } catch { /* An unavailable host grant invalidates the registration's former positions. */ }
    live = undefined;
    return undefined;
  };
}

type Served = Promise<Record<string, unknown>>;

/**
 * With a byte budget the reader takes the request as a question it asks
 * itself, AFTER it has read the grant: a caller with no grant is refused
 * before its arguments are judged, and bare. Every other refusal says why,
 * when the sentence fits the budget (`./overviewBudget/refusal.ts`).
 */
export function overviewReader(session: InteractionSession, allowActors: boolean,
  current: (() => OverviewReadGrant | undefined) | undefined, maxBytes: number, origins?: boolean, acts?: DeclaredActs): (ask: OverviewAsk) => Served;
export function overviewReader(session: InteractionSession, allowActors: boolean,
  current: (() => OverviewReadGrant | undefined) | undefined, maxBytes?: undefined, origins?: boolean, acts?: DeclaredActs): (asked: OverviewRequest) => Served;
export function overviewReader(session: InteractionSession, allowActors: boolean,
  current: (() => OverviewReadGrant | undefined) | undefined, maxBytes?: number, origins = false, acts?: DeclaredActs) {
  if (origins && !current) throw new Error('path origins require an exact-position reader');
  if (maxBytes !== undefined) {
    if (!current || !Number.isSafeInteger(maxBytes) || maxBytes < MIN_OVERVIEW_BYTES) {
      throw new RangeError('An overview budget requires a read grant callback and an integer of at least ' + MIN_OVERVIEW_BYTES + ' bytes.');
    }
    const authorized = scopedMemo(session, current, allowActors, origins, true);
    return async (ask: OverviewAsk) => {
      const initial = authorized();
      if (!initial || (origins && !canReadOrigins(session, initial.origins))) return overviewRefusal();
      const stillAuthorized = () => authorized() === initial && (!origins || canReadOrigins(session, initial.origins));
      const saying = (cause: Cause) => withDetail(overviewRefusal(), refusalSentence(cause), maxBytes);
      const why = (cause: Cause) => stillAuthorized() ? saying(cause) : overviewRefusal();
      const asked = ask();
      if ('refused' in asked) return why(asked.refused);
      try {
        const raw = await fullAnswer(session, initial.memo.selectionActors, asked.of, acts);
        if (!stillAuthorized()) return overviewRefusal();
        const full = origins ? withOrigins(raw, initial.origins) : raw;
        const pending = initial.memo.prepareBudgeted(full, asked, maxBytes);
        if (!stillAuthorized()) return overviewRefusal();
        if ('refused' in pending) return saying(pending.refused);
        initial.memo.publishPosition(pending.position);
        return pending.reply;
      } catch {
        return why({ why: 'failed' });
      }
    };
  }
  if (!current) {
    const ordinary = new OverviewMemo(false, allowActors);
    return async (asked: OverviewRequest) => ordinary.serve(asServed(await fullAnswer(session, allowActors, asked.of, acts)), asked);
  }
  const authorized = scopedMemo(session, current, allowActors, origins);
  return async (asked: OverviewRequest) => {
    const initial = authorized();
    if (!initial) return unavailable();
    if (origins) {
      if (!canReadOrigins(session, initial.origins)) return unavailable();
      const full = await fullAnswer(session, initial.memo.selectionActors, asked.of, acts);
      if (authorized() !== initial || !canReadOrigins(session, initial.origins)) return unavailable();
      const proposed = initial.memo.fork();
      const reply = proposed.serve(asServed(withOrigins(full, initial.origins)), asked);
      if (authorized() !== initial || !canReadOrigins(session, initial.origins)) return unavailable();
      initial.memo = proposed;
      return reply;
    }
    // Each registration captures the reader ID by value, even when the host reuses a grant object.
    let full = await fullAnswer(session, initial.memo.selectionActors, asked.of, acts);
    const latest = authorized();
    if (!latest || latest.reader !== initial.reader) return unavailable();
    if (latest !== initial) {
      full = await fullAnswer(session, latest.memo.selectionActors, asked.of, acts);
      if (authorized() !== latest) return unavailable();
    }
    return latest.memo.serve(asServed(full), asked);
  };
}
