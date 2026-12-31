import type { Row } from '../../../data/index.js';
import type { DeclaredBy } from '../../names/declarer.js';
import type { LandedName, SupersededName } from '../../names/rule.js';

/** How a declaring act stands to the declaration in force under its id (`declaringHow`). */
export type Declaring = 'new' | 'same' | 'adopts';

/** What an act's commit records of the declaration it ran, beside the record itself (`AnalysisAct`): `declares` is false for a carried step, where something else is in force; `declaredBy` is who declared what it ran, `undefined` where nobody can tell, and the commit says it where its actor would mislead (`declaredByOn`). */
export interface Admitted {
  readonly supersedes: readonly SupersededName[];
  readonly adopts: boolean;
  readonly declares: boolean;
  readonly declaredBy: DeclaredBy | undefined;
}

/**
 * The name rule's part of one act (`performAnalysis`): `rowsRead` once its rows
 * are read, `admit` synchronously before its commit — the refusal, or what the
 * commit records — and `confirm` with the commit that landed. `agent`: the act
 * introduces names with an agent's authority, so the writers ask the source law
 * of reads-alike too.
 */
export interface ActGate {
  readonly agent: boolean;
  readonly rowsRead?: (rows: readonly Row[]) => string | undefined;
  readonly admit: (lands: readonly LandedName[]) => { readonly refusal: string } | Admitted;
  readonly confirm: (commitId: string) => void;
  /** Called once when the act ends, however it ends. */
  readonly ended?: () => void;
}

/** The error an act on an id nothing declares throws. */
export const unknownAnalysis = (id: string): Error => new Error(`vizfootprint: unknown analysis "${id}" — declare it in the def or pass { def }`);
