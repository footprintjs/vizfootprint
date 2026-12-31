import type { Actor } from '../../../cause/index.js';
import type { AgentCallIdentity } from '../../../log/index.js';
import type { Approved } from '../../approvedAct.js';
import { registerAnalysisSlot, sameCode } from '../../../def/register.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import { PublicationScope } from '../../publicationScope.js';
import { decideTaking, refusalFor } from '../../names/decide.js';
import { declarationSizeRefusal, pairsRefusal } from '../../names/bounds.js';
import { isAgentDeclarer, type SupersededName } from '../../names/rule.js';
import { stampCause } from '../../stampCause.js';
import type { AnalysisCommit, DeclareAnalysisOptions } from '../../types.js';
import type { LiveSession } from '../state.js';
import { type Declaring, unknownAnalysis } from './contract.js';
import { broughtContext } from './context.js';
import { nameWorld } from './nameWorld.js';
import { firstToCarry } from './registry.js';
import { noteRanBy, ranByNow, whoseRan, type RanBy } from './ranBy.js';
import { sameDeclaration, declarationOf, actorStated, isInForce } from './declaration.js';
import { barredToAgents, type CarriedStep } from './carriedStep.js';
import { performAnalysis } from './perform.js';

/**
 * Is this act an agent's? Its actor exactly as its commit will name it. A
 * cause the library cannot read is judged by the actor it claims: an agent's
 * act then throws in its own words before anything is done
 * (`agentAct`), and any other act throws where it always did.
 */
export function isAgentAct(session: LiveSession, opts: DeclareAnalysisOptions): boolean {
  return (actorOf(session, opts) ?? opts.as ?? (opts.cause as { readonly requestedBy?: unknown } | undefined)?.requestedBy) === 'agent';
}

/** The act's actor as its commit will name it, or `undefined` for a cause the library cannot read (the act throws where it always did). */
export function actorOf(session: LiveSession, opts: DeclareAnalysisOptions): Actor | undefined {
  try {
    return stampCause(opts.cause ?? { requestedBy: opts.as ?? session.defaultActor, computedBy: 'system' }, 'analyze', opts.as).requestedBy;
  } catch {
    return undefined;
  }
}

/** How a declaring act stands to the declaration in force under its id: a new one, the same record again, or an agent's record a non-agent act adopts. */
export function declaringHow(session: LiveSession, id: string, module: RegisteredAnalysis, agent: boolean): Declaring {
  if (!sameDeclaration(session, id, module)) return 'new';
  return !agent && isAgentDeclarer(session.analysisDeclaredBy(id)) ? 'adopts' : 'same';
}

/**
 * AN ACT NO AGENT MADE — performed as the build before the name rule
 * performed it. A declaration it brings is registered at once, before the
 * act runs, where every other act can see it, and stays registered however
 * the act ends; no id and no name is held for it, and the name rule never
 * refuses it. What the session adds is bookkeeping only: who declared what
 * is in force (the act's commit, once it lands, if its declaration is still
 * the one in force), and on its commit, `adopts`, `supersedes` and
 * `declaredBy` when an agent's analysis is involved — absent otherwise.
 *
 * `carried` is what a step carried to this path ran (`./carriedStep.ts`): the
 * act runs it, registers nothing and declares nothing.
 */
export function otherAct(session: LiveSession, id: string, opts: DeclareAnalysisOptions, agentCall: AgentCallIdentity | undefined, approved: Approved | undefined, publication: PublicationScope, built: RegisteredAnalysis | undefined, carried: CarriedStep | undefined): Promise<AnalysisCommit> {
  let how: Declaring | 'run' = 'run';
  let module = carried?.analysis;
  /** Who declared what it runs, as it begins and then as it commits. */
  const before = carried === undefined ? session.analysisDeclaredBy(id) : carried.declarer;
  let ranBy: RanBy = 'this act';
  if (opts.def) {
    module = built ?? registerAnalysisSlot(id, opts.def, broughtContext(session, opts.table));
    how = declaringHow(session, id, module, false);
    // the same record again changes nothing; a new one is nobody's act until its commit lands; an adopted one stays its agent's until then
    if (how !== 'same') session.localAnalyses.set(id, module);
    if (how === 'new') {
      session.localDeclaredBy.set(id, null);
      const actor = actorOf(session, opts);
      if (actor !== undefined) session.broughtBy.set(id, { module, actor, ended: false });
    }
  }
  const analysis = module ?? session.analysis(id);
  const declaration = declarationOf(session, id, analysis, opts, false);
  return performAnalysis(session, id, opts, agentCall, approved, publication, analysis, {
    agent: false,
    admit: (lands) => {
      const brings = how === 'new' || how === 'adopts';
      const taking = declaration(brings ? 'this act' : undefined);
      const { supersedes } = decideTaking(nameWorld(session), taking, lands) as { readonly supersedes: readonly SupersededName[] };
      if (!brings) ranBy = ranByNow(session, id, analysis!, before);
      // it adopts only if its declaration is still the one in force when its commit lands
      return { supersedes, adopts: how === 'adopts' && session.localAnalyses.get(id) === module, declares: carried === undefined || isInForce(session, id, carried.analysis), declaredBy: whoseRan(ranBy, taking.actor) };
    },
    confirm: (commitId) => {
      if (how !== 'run' && how !== 'same' && session.localAnalyses.get(id) === module) session.localDeclaredBy.set(id, commitId);
      else if (firstToCarry(session, id, analysis)) session.localDeclaredBy.set(id, commitId);
      noteRanBy(session, commitId, ranBy);
    },
    ended: () => {
      const brought = session.broughtBy.get(id);
      if (module !== undefined && brought?.module === module) brought.ended = true;
    },
  }, carried?.columns);
}

/**
 * AN AGENT'S ACT — it yields. A declaration it brings is PRIVATE to the act
 * until its commit: the act runs the module it was handed, and nothing is
 * registered where another act could see it. It is judged before it runs
 * (`decideTaking`: the id, the rows it chose, the names its record brings,
 * its bound) and again at its own commit, against what is in force THEN; the
 * judgement, the commit and the registration are one synchronous step. If a
 * person's or the host's act took the id or a name meanwhile, it is refused
 * in words; against another agent's act, the later commit stands (two acts read at one position cannot both
 * land: the second to commit is refused as moved, `heldGuard`). On any
 * other way out — a refusal, a throw, an abort — nothing was registered.
 *
 * What a step carried to this path ran (`carried`, `./carriedStep.ts`) is judged
 * as a declaration the act brings, unless it is what is in force; it is not
 * registered when it lands.
 */
export function agentAct(session: LiveSession, id: string, opts: DeclareAnalysisOptions, agentCall: AgentCallIdentity | undefined, approved: Approved | undefined, publication: PublicationScope, built: RegisteredAnalysis | undefined, rowsFixedByHostDoor: boolean, carried: CarriedStep | undefined): Promise<AnalysisCommit> {
  // the act's actor as its commit will name it: a cause the library cannot read throws here, before anything is done
  stampCause(opts.cause ?? { requestedBy: opts.as ?? session.defaultActor, computedBy: 'system' }, 'analyze', opts.as);
  // every refusal of an agent's act says how to name the actor when nobody did (`decideTaking` adds it to its own)
  const stated = actorStated(session, opts);
  const refuse = (kind: RegisteredAnalysis['kind'], detail: string): AnalysisCommit => ({
    analysisId: id,
    kind,
    result: { ok: false, reason: 'guard-failed', detail },
    gap: session.gapLedger.file('guard-failed', 'declareAnalysis', detail, id),
  });
  let module = carried?.analysis;
  if (opts.def !== undefined) {
    module = built ?? registerAnalysisSlot(id, opts.def, broughtContext(session, opts.table));
    const tooLarge = module.record === undefined ? undefined : declarationSizeRefusal(id, module.record);
    if (tooLarge !== undefined) return Promise.resolve(refuse(module.kind, refusalFor(tooLarge, stated)));
  }
  /** What the act runs: its own new declaration, or the one in force (a plain run, the same record brought again, or a carried step that ran its very code). */
  const inForce = session.analysis(id);
  const how: Declaring | 'run' = module === undefined || (carried !== undefined && inForce !== undefined && sameCode(carried.analysis, inForce)) ? 'run' : declaringHow(session, id, module, true);
  const barred = carried !== undefined && how === 'new' ? barredToAgents(session, id) : undefined;
  if (barred !== undefined) return Promise.resolve(refuse(carried!.analysis.kind, barred));
  const analysis = how === 'new' ? module : inForce;
  const declaration = declarationOf(session, id, analysis, opts, rowsFixedByHostDoor);
  // an id nothing declares: the act throws where it always did, naming it
  if (analysis === undefined) return Promise.reject(unknownAnalysis(id));
  const early = decideTaking(nameWorld(session), declaration(how === 'new' ? 'this act' : undefined), []);
  if ('refusal' in early) return Promise.resolve(refuse(analysis.kind, early.refusal));
  /** How the act stands at its commit: a new declaration may meanwhile have become the very record in force. */
  let landing: Declaring | 'run' = how;
  let ranBy: RanBy = 'this act';
  return performAnalysis(session, id, opts, agentCall, approved, publication, analysis, {
    agent: true,
    rowsRead: (rows) => {
      const tooMany = opts.def !== undefined && module?.record !== undefined ? pairsRefusal(id, module.record, rows.length) : undefined;
      return tooMany === undefined ? undefined : refusalFor(tooMany, stated);
    },
    admit: (lands) => {
      if (how === 'new') landing = sameDeclaration(session, id, module!) ? 'same' : 'new';
      // a run of the declaration in force lands only if it still is: its commit carries the record it ran
      else if (session.analysis(id) !== inForce) return { refusal: refusalFor(`analysis "${id}" was declared again while this act ran — nothing landed; run it again to run the declaration now in force`, stated) };
      const taking = declaration(landing === 'new' ? 'this act' : undefined);
      const decided = decideTaking(nameWorld(session), taking, lands);
      if ('refusal' in decided) return decided;
      if (landing !== 'new' || carried !== undefined) ranBy = ranByNow(session, id, analysis, carried === undefined ? session.analysisDeclaredBy(id) : carried.declarer);
      return { supersedes: decided.supersedes, adopts: false, declares: carried === undefined || landing !== 'new', declaredBy: whoseRan(ranBy, taking.actor) };
    },
    confirm: (commitId) => {
      if (firstToCarry(session, id, analysis)) session.localDeclaredBy.set(id, commitId);
      noteRanBy(session, commitId, ranBy);
      if (landing !== 'new' || carried !== undefined) return;
      session.localAnalyses.set(id, module!);
      session.localDeclaredBy.set(id, commitId);
    },
  }, carried?.columns);
}
