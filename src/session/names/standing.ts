/**
 * WHAT STANDS UNDER EACH ID, AND WHOSE EACH STEP IS, as a log is read in its order.
 *
 * How each commit that is read back (`../runtime/replay/restore.ts`) changes that:
 *
 * - the record that a commit carries takes force, and its commit is who declared it. The very
 *   record that stands there already changes nothing, so a plain run of it does not either. One
 *   thing does: a record that an agent declared is somebody else's from the first act on that
 *   brings it as their own;
 * - a step of code puts an end to the record that stood there. No commit carries code, so what
 *   this session has under the id by itself stands there again. Where it has nothing, the id is
 *   still that of whoever declared the code;
 * - a commit that says it declares nothing leaves what stands there. Where nothing does, as in
 *   the log of one path alone, its record is the only one known under the id, and takes force;
 * - what is the definition's or the host's in this session is never an agent's by what a log says.
 *
 * WHOSE A STEP IS, its commit says (`./declarer.ts`). A commit of 14.0.0 or before does not: it is
 * its actor's then, but for an agent's, who may have run anybody's. What it ran is what stood there,
 * where it is the same. Something else may be the agent's own, or not: what the host had registered
 * is not in the log, nor is an act that did not land. Where the log or this session shows that it was
 * not, nobody can tell whose it was (`undefined`): an agent does not declare over what somebody else
 * did, and a step of another path need not be the agent's who brought it. WHAT IS LEFT is a record
 * that no commit before it speaks for, under an id where nothing stands. It counts as the agent's.
 *
 * TWO ANSWERS ABOUT ONE STEP, as two things are asked. Who may take its names is asked of `declarer`,
 * and what nobody can tell is not an agent's there. Whether a log contradicts itself is asked of
 * `mayBeAgents` (`./replay.ts`), and there it may be one's. Of a commit that says whose it ran, both
 * say the same.
 */
import type { Actor } from '../../cause/index.js';
import type { BuiltinAnalysisDecl } from '../../def/builtinAnalyses.js';
import { declarerSaidBy, type DeclaredBy } from './declarer.js';
import type { DeclarationInForce } from './decide.js';
import { isAgentDeclarer, type NameDeclarer } from './rule.js';

/** What the commit of an analysis step says of what it ran. */
export interface StepSaid {
  readonly commitId: string;
  readonly analysisId: string;
  readonly actor: Actor;
  /** The record it ran, or `undefined` for code. */
  readonly record: BuiltinAnalysisDecl | undefined;
  readonly declaredBy: DeclaredBy | undefined;
  /** It ran a step of another path here (`Cause.replayedFrom`). */
  readonly carried: boolean;
  readonly declares: boolean;
  readonly adopts: boolean;
}

/** What the log then tells of the step. */
export interface StepRead {
  /** Whose declaration it ran; `undefined` where nobody can tell. */
  readonly declarer: NameDeclarer | undefined;
  /** Can the log be read as saying that it was an agent's? Asked before a log is refused (`./replay.ts`), so everything it leaves open counts as yes. */
  readonly mayBeAgents: boolean;
  /**
   * Can what stood there, for all that the log says, have been the record of an agent that somebody then takes as their
   * own (`adopts`)? It need not be in the log: a log of one path lacks the steps of the others.
   */
  readonly mayAdopt: boolean;
}

interface Standing {
  /** The record as JSON; `undefined` for code. */
  readonly json: string | undefined;
  /** The commit it came with; `undefined` for what this session has by itself. */
  readonly commitId: string | undefined;
  readonly declarer: NameDeclarer | undefined;
  readonly mayBeAgents: boolean;
}

const jsonOf = (record: BuiltinAnalysisDecl | undefined): string | undefined => (record === undefined ? undefined : JSON.stringify(record));

function mayBeAgents(step: StepSaid, same: Standing | undefined): boolean {
  if (step.declaredBy !== undefined) return step.declaredBy === 'agent';
  if (step.record === undefined || step.carried || !step.declares) return true;
  if (step.actor === 'agent') return same === undefined || same.commitId === undefined || same.mayBeAgents;
  return same !== undefined && same.mayBeAgents && !step.adopts;
}

export class Standings {
  private readonly own = new Map<string, Standing>();
  private readonly now: Map<string, Standing>;

  /** `declarations`: what the session has by itself, before the log. */
  constructor(declarations: Iterable<DeclarationInForce>) {
    for (const { id, record, declarer } of declarations) this.own.set(id, { json: jsonOf(record), commitId: undefined, declarer, mayBeAgents: isAgentDeclarer(declarer) });
    this.now = new Map(this.own);
  }

  /** The next step of the log. */
  read(step: StepSaid): StepRead {
    const json = jsonOf(step.record);
    const before = this.now.get(step.analysisId);
    // no commit says which code it ran: what this session has there, or whatever code stands there, is taken for it
    const same = before !== undefined && (before.json === json || (json === undefined && before.commitId === undefined)) ? before : undefined;
    const read = { declarer: this.declarerOf(step, before, same), mayBeAgents: mayBeAgents(step, same) };
    // an older commit of code that was brought over does not say that it declares nothing
    const declaresNothing = !step.declares || (step.carried && step.declaredBy === undefined && !step.adopts && (same !== undefined || json === undefined));
    if (before === undefined || !declaresNothing) this.now.set(step.analysisId, this.after(step, json, same, read));
    return { ...read, mayAdopt: json !== undefined && (before?.commitId === undefined || before.mayBeAgents) };
  }

  /** What the log declared last under each id, by the commit that has it: a record, or code that is not here. What the session has there by itself is not among them. */
  *fromLog(): Iterable<{ readonly id: string; readonly commitId: string }> {
    for (const [id, { commitId }] of this.now) if (commitId !== undefined) yield { id, commitId };
  }

  private declarerOf({ analysisId, commitId, actor, record, declaredBy, carried }: StepSaid, before: Standing | undefined, same: Standing | undefined): NameDeclarer | undefined {
    if (declaredBy === undefined && actor === 'agent') {
      if (same !== undefined) return same.declarer;
      if (record === undefined) return this.own.get(analysisId)?.declarer;
      if (carried || (before !== undefined && !isAgentDeclarer(before.declarer))) return undefined;
    }
    const says = declaredBy ?? actor;
    return same !== undefined && isAgentDeclarer(same.declarer) === (says === 'agent') ? same.declarer : declarerSaidBy(commitId, says);
  }

  private after({ commitId, analysisId }: StepSaid, json: string | undefined, same: Standing | undefined, read: Omit<StepRead, 'mayAdopt'>): Standing {
    const its = { json, commitId, ...read };
    if (same === undefined) return json === undefined ? (this.own.get(analysisId) ?? its) : its;
    return isAgentDeclarer(same.declarer) && !isAgentDeclarer(read.declarer) ? its : { ...same, mayBeAgents: read.mayBeAgents };
  }
}
