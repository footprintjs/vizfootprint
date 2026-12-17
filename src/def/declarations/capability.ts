import type { EmissionKind } from '../../links/types.js';
import type { GammaSequence } from '../../fdr/index.js';
import type { IntentDecl } from './intents.js';

/** R14 honest capability envelope for a view (its adapter may narrow this further at mount). */
export interface CapabilityDecl {
  readonly viewId: string;
  /** Can this view emit selections at all? A `false` here makes every probe a typed `guard-failed` gap. */
  readonly canProbe: boolean;
  /**
   * Which emission kinds it can produce (`'cell'` = the D30 compound —
   * a heatmap declares `['cell']`; `'match'` = the SET-1 many-values select).
   * Default: every kind is allowed. A view that declares `'point'` may also
   * emit `'match'` — a set is a point's plural, never a new capability.
   *
   * Spelled `EmissionKind` rather than a literal union, and so is
   * {@link AdapterCapabilities.encodings}: one idea, one declaration. The
   * literal restatement here and in the session's twin drifted — the twin
   * never gained `'match'` — while `voiceOf`, the one reader of both, had
   * always typed it as the full set.
   */
  readonly encodings?: readonly EmissionKind[];
  /** Which data fields it encodes (informational; drives readiness hints). */
  readonly fields?: readonly string[];
  /**
   * WHY THIS VIEW IS OUTSIDE THE SELECTION GRAMMAR, in the def's own words —
   * declarable only beside `canProbe: false`, which is the whole of what it
   * explains.
   *
   * THE DEFECT IT ANSWERS, measured by a consumer desk: a pane whose rows are
   * not in the data space at all was saying *"the selection elsewhere cannot be
   * judged here"* — which is the sentence for a clause that SET OUT and could
   * not be judged, and reads exactly like a fault. The truth is the opposite:
   * no clause can ever be ABOUT that view, and the def declared exactly that.
   * The library knew it (`canProbe: false` ⇒ an empty voice, `voiceOf`) and did
   * not SAY it, so every host rebuilt the sentence from two booleans and wrote
   * its own words for a fact the declaration already held.
   *
   * It is echoed VERBATIM to a reader's side (`ViewInfo.silent.words`), the
   * `label` / `chartKind` precedent: the library never authors prose for a
   * screen, it carries the author's.
   *
   * Optional beside a `canProbe: false` that says nothing: the TYPED fact
   * crosses either way, so a renderer can tell *no clause can reach me* from
   * *a clause reached me and I could not judge it* without these words.
   */
  readonly silentBecause?: string;
}

/** L4 defaults for the session's online-FDR stepper. `gamma` is a developer-authored sequence (optional). */
export interface FdrDecl {
  readonly procedure: 'LORD++' | 'alpha-investing';
  readonly alpha: number;
  readonly w0?: number;
  readonly omega?: number;
  readonly gamma?: GammaSequence;
}

export interface AgentDecl {
  /** Per-verb dual-intent overrides (R11). Absent verbs use {@link DEFAULT_INTENTS}. */
  readonly intents?: readonly IntentDecl[];
}
