import type { InteractionSession } from '../session/index.js';
import type { AnswerBasis } from './basis.js';
import { narrowParts, type OverviewPositionDisclosure } from './narrow.js';
import type { OverviewReadGrant } from './port.js';

export const LENS_MEMO_DEPTH = 4;
export type FullOverview = Record<string, unknown> & { asOf: string; basis: AnswerBasis };
type Request = { readonly of?: ReadonlySet<string>; readonly since?: string };
const unavailable = () => ({ ok: false, reason: 'READ_POSITION_UNAVAILABLE' });

class OverviewMemo {
  // Default readers key by offer stamp. A null value means that stamp described two answers.
  // Opt-in readers key only by the opaque positions issued to this registration.
  private readonly entries = new Map<string, string | null>();

  constructor(readonly exact: boolean, readonly selectionActors: boolean) {}

  private insert(key: string, bytes: string): void {
    if (this.entries.size === LENS_MEMO_DEPTH) this.entries.delete(this.entries.keys().next().value!);
    this.entries.set(key, bytes);
  }

  private remember(full: FullOverview, complete: boolean): AnswerBasis {
    if (this.exact && !complete) return full.basis;
    const bytes = JSON.stringify(full);
    if (this.exact) {
      for (const [position, held] of this.entries) {
        if (held === bytes) return { ...full.basis, readPosition: position };
      }
      const position = 'r-' + crypto.randomUUID();
      this.insert(position, bytes);
      return { ...full.basis, readPosition: position };
    }
    const prior = this.entries.get(full.asOf);
    if (prior === undefined) this.insert(full.asOf, bytes);
    else if (prior !== bytes) this.entries.set(full.asOf, null);
    return full.basis;
  }

  serve(full: FullOverview, asked: Request): Record<string, unknown> {
    let previous: Record<string, unknown> | undefined;
    let since: OverviewPositionDisclosure | undefined;
    if (asked.since !== undefined) {
      const requested = asked.since;
      const held = this.entries.get(requested);
      if (typeof held === 'string') {
        previous = JSON.parse(held);
        since = { requested, served: 'delta' };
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
    const basis = this.remember(full, asked.of === undefined);
    const { parts, omitted } = narrowParts(full, { wanted: asked.of, previous });
    return { ok: true, ...parts, basis, ...(since && { since }), ...(omitted.length > 0 && { omitted }) };
  }
}

/** The host supplies one live grant per reader registration. Changing the grant discards the entire registration cache. */
function scopedMemo(session: InteractionSession, current: () => OverviewReadGrant | undefined, allowActors: boolean) {
  let live: { grant: OverviewReadGrant; reader: string; revision: string; memo: OverviewMemo } | undefined;
  return () => {
    try {
      const grant = current();
      if (grant?.session === session) {
        const { reader, revision } = grant;
        if (typeof reader === 'string' && reader.length > 0 && typeof revision === 'string' && revision.length > 0) {
          const actors = allowActors && grant.selectionActors === true;
          if (!live || grant !== live.grant || reader !== live.reader || revision !== live.revision || actors !== live.memo.selectionActors) {
            live = { grant, reader, revision, memo: new OverviewMemo(true, actors) };
          }
          return live;
        }
      }
    } catch { /* An unavailable host grant invalidates the registration's former positions. */ }
    live = undefined;
    return undefined;
  };
}

export function overviewReader(session: InteractionSession, allowActors: boolean,
  current: (() => OverviewReadGrant | undefined) | undefined, fullAnswer: (actors: boolean) => Promise<FullOverview>) {
  if (!current) {
    const ordinary = new OverviewMemo(false, allowActors);
    return async (asked: Request) => ordinary.serve(await fullAnswer(allowActors), asked);
  }
  const authorized = scopedMemo(session, current, allowActors);
  return async (asked: Request) => {
    const initial = authorized();
    if (!initial) return unavailable();
    // Each registration captures the reader ID by value, even when the host reuses a grant object.
    let full = await fullAnswer(initial.memo.selectionActors);
    const latest = authorized();
    if (!latest || latest.reader !== initial.reader) return unavailable();
    if (latest !== initial) {
      full = await fullAnswer(latest.memo.selectionActors);
      if (authorized() !== latest) return unavailable();
    }
    return latest.memo.serve(full, asked);
  };
}
