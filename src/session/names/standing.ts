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
 *   this session has under the id by itself stands there again, or nothing;
 * - a commit that says it declares nothing leaves what stands there. Where nothing does, as in
 *   the log of one path alone, its record is the only one known under the id, and takes force;
 * - what is the definition's or the host's in this session is never an agent's by what a log says.
 *
 * WHOSE A STEP IS, its commit says (`./declarer.ts`). A commit of 14.0.0 or before does not: it is
 * its actor's then, but for an agent's, who may have run anybody's. That one belongs to who declared
 * the record that stood there, and for code nobody can tell (`undefined`), unless this session has
 * code of its own there. WHAT SUCH A LOG CANNOT SHOW: that an agent's run was the first of a record
 * which the host or the definition of that time declared, or an act that did not land. It looks like
 * a declaration of the agent's own, and is read as one, unless this session declares that record too.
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
  /** It ran the very record that stood there, and that may have been an agent's. */
  readonly ranAgents: boolean;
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
    const read = { declarer: this.declarerOf(step, same), mayBeAgents: mayBeAgents(step, same) };
    // an older commit of a step that was brought over does not say that it declares nothing
    const declaresNothing = !step.declares || (step.carried && step.declaredBy === undefined && !step.adopts && (same !== undefined || json === undefined));
    if (before === undefined || !declaresNothing) this.now.set(step.analysisId, this.after(step, json, same, read));
    return { ...read, ranAgents: json !== undefined && same !== undefined && same.mayBeAgents };
  }

  /** What the log leaves in force: each id, and the commit whose record it is. What the session has by itself is not among them, nor is code. */
  *fromLog(): Iterable<{ readonly id: string; readonly commitId: string }> {
    for (const [id, { json, commitId }] of this.now) if (json !== undefined && commitId !== undefined) yield { id, commitId };
  }

  private declarerOf({ analysisId, commitId, actor, record, declaredBy }: StepSaid, same: Standing | undefined): NameDeclarer | undefined {
    const says = declaredBy ?? actor;
    const onlyRan = declaredBy === undefined && actor === 'agent';
    if (same !== undefined && (onlyRan || isAgentDeclarer(same.declarer) === (says === 'agent'))) return same.declarer;
    return onlyRan && record === undefined ? this.own.get(analysisId)?.declarer : declarerSaidBy(commitId, says);
  }

  private after({ commitId, analysisId }: StepSaid, json: string | undefined, same: Standing | undefined, read: Omit<StepRead, 'ranAgents'>): Standing {
    const its = { json, commitId, ...read };
    if (same === undefined) return json === undefined ? (this.own.get(analysisId) ?? its) : its;
    return isAgentDeclarer(same.declarer) && !isAgentDeclarer(read.declarer) ? its : { ...same, mayBeAgents: read.mayBeAgents };
  }
}
