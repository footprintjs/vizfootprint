import { kindsIn, tablesMintedBy } from '../../../def/builtinAnalyses.js';
import type { GapCode } from '../../types.js';
import type { LiveSession } from '../state.js';
import { tableFor } from '../read/views.js';

/**
 * A view may draw a table an ACT mints (an aggregate's landed table — the
 * def door reads that off the declaration, `../../../def/builtinAnalyses.ts` ·
 * `tablesMintedBy`). Such a table exists where its act landed, so whether the
 * view can be probed is a question about THIS CURSOR, not about the
 * definition: refused before the act, landing after it, refused again after
 * a seek back past it.
 *
 * It names the act, because the act is the repair. This is the honest
 * replacement for a definition declaring such a view `canProbe: false` — a
 * chart a reader can see and can never click, with no sentence saying why.
 * The voice is `viewQuery`'s `unknown-table`: the read door's twin refusal.
 */
export function tableNotHere(session: LiveSession, viewId: string): { readonly code: GapCode; readonly detail: string } | null {
  const table = tableFor(session, viewId);
  // WHY the act is asked FIRST: a DECLARED table is in `runtime.tables` and so is at every cursor, which
  // leaves today's law (the column check each probe path makes next, in its own sentences) untouched for
  // every ordinary view — and leaves no branch here that nothing can reach.
  const act = mintingActOf(session, table);
  if (act === undefined || session.tablesAt().includes(table)) return null;
  return { code: 'needs-act', detail: `view "${viewId}" draws "${table}", which the act "${act}" mints — it has not landed on this path` };
}

/**
 * Which declared act lands this table name, if any.
 *
 * WHY it reads `tablesMintedBy` — the ONE owner (`../../../def/builtinAnalyses.ts`) —
 * off the def, and not a registry scan of its own: any table a LAYER can name
 * was already accepted by this SAME reader at build (`../../../def/layers.ts`, law
 * 2), so a second, independently-derived answer over `this.runtime.analyses`
 * could only ever repeat what this map already says, or silently drift from
 * it — two owners for one question. (An analysis registered after build via
 * `registerAnalysis` cannot back a LAYER either way: a layer's table is fixed
 * from the def at build, and any table it names was already required to be
 * declared or minted THEN.)
 */
export function mintingActOf(session: LiveSession, table: string): string | undefined {
  return tablesMintedBy(session.runtime.def, kindsIn(session.runtime)).get(table)?.analysisId;
}
