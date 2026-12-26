import { ANALYSIS_VIEW_PREFIX, foldStateAt, keysOf } from '../../../branches/index.js';
import { clauseFields } from '../../../data/index.js';
import type { CommitRecord } from '../../../log/index.js';
import { messageOf } from '../../gapLedger.js';
import { notToBeMade, readAbsent, readsMissing, stepTold, type NotCarried, type StepTold } from '../analysis/carriedStep.js';
import type { AbsentName } from '../read/derived.js';
import { tableFor } from '../read/views.js';
import { absentHere, readsAbsent, type Absent, type PickSaid } from '../replay/notMade.js';
import type { LiveSession } from '../state.js';
import { walkMissing, walkMissingHere } from './walkAgain.js';

const NONE: ReadonlyMap<string, AbsentName> = new Map();
const PICK = 'selection:';

/**
 * WHAT A PATH LEAVES BEHIND while it is adopted (`./adopt.ts`).
 *
 * This session cannot make every step again as the step it was: no log has the rows that an app handed in, for one
 * (`../analysis/carriedStep.ts`). What such a step landed does not come over then. A later step that read it would give
 * another answer here: over nothing, or over a column that this path happens to have under that name. So that step stays
 * behind too, and with it whatever read what IT landed.
 *
 * A pick on such a column cannot be made here either. Its view picks otherwise here from then on, and a step whose rows it
 * had chosen would count other rows: it stays behind as well, until a pick of that view or the clear of one comes over, or
 * no pick of it is in force on either path.
 *
 * After a step that is not carried for any other reason, the later ones read what this path has.
 */
export class LeftBehind {
  private readonly tables = new Map<string, AbsentName>();
  private readonly columns = new Map<string, Map<string, AbsentName>>();
  /** The views that pick otherwise here than there, by what is missing for it. */
  private readonly views = new Map<string, AbsentName>();
  private readonly names: Absent = { tables: this.tables, columnsOf: (table) => this.columns.get(table) ?? NONE };

  constructor(private readonly session: LiveSession) {}

  /** Why a step stays behind, or undefined where it may be carried. What it read is asked only where something is missing: any other adopt takes the turns it always took. */
  why(commit: CommitRecord): NotCarried | undefined | Promise<NotCarried | undefined> {
    const step = isAnalysis(commit) ? stepTold(this.session, commit) : undefined;
    const why = step === undefined ? undefined : notToBeMade(step);
    if (why !== undefined || this.nothingMissing) return why;
    // an engine that throws when it is asked must not take the report of the adopt with it (`./adopt.ts`): that step is not carried
    return this.readsMissing(commit, step).catch((error: unknown) => ({ code: 'guard-failed', detail: `replaying this step threw: ${messageOf(error)}`, target: commit.id, given: false }));
  }

  /** This path did not take a step: `why`, or for a reason of its own. */
  refused(commit: CommitRecord, why: NotCarried | undefined): void {
    if (why !== undefined && isAnalysis(commit)) {
      const step = stepTold(this.session, commit);
      for (const name of step.lands) this.leave({ ...name, analysisId: step.analysisId, commitId: commit.id, given: why.given });
    }
    const views = viewsPickedBy(commit);
    if (this.nothingMissing || views.length === 0) return;
    const there = foldStateAt(this.session.log.records, commit.id);
    for (const viewId of views) {
      const missing = why?.missing ?? this.missingFor(commit, viewId);
      if (!there.has(`${PICK}${viewId}`) && !this.session.activeFilters.has(viewId)) this.views.delete(viewId); // no pick there, and none here
      else if (missing !== undefined) this.views.set(viewId, missing);
    }
  }

  /** A step came over: what it landed or picked stands here now, and the steps after it read that. */
  carried(commit: CommitRecord): void {
    for (const viewId of viewsPickedBy(commit)) this.views.delete(viewId);
    if (this.nothingMissing || !isAnalysis(commit)) return;
    for (const { kind, name, table } of stepTold(this.session, commit).lands) {
      if (kind === 'column') this.columns.get(table)?.delete(name);
      else for (const names of [this.tables, this.columns]) names.delete(name); // a table made anew has none of the old one's columns
    }
  }

  private get nothingMissing(): boolean {
    return this.tables.size + this.columns.size + this.views.size + this.session.notMade.length === 0;
  }

  private leave(name: AbsentName): void {
    if (name.kind === 'table') this.tables.set(name.name, name);
    else this.columns.set(name.table, (this.columns.get(name.table) ?? new Map<string, AbsentName>()).set(name.name, name));
  }

  /** Asked of what no replay made again here, and of what this path left behind so far. */
  private async readsMissing(commit: CommitRecord, step: StepTold | undefined): Promise<NotCarried | undefined> {
    const { session, names } = this;
    if (step !== undefined) {
      const why = await readsMissing(session, step);
      if (why !== undefined) return why;
      const missing = await readsAbsent(session, { ...step, analysis: step.analysis!, picks: this.picksAt(commit.parent) }, names);
      return missing === undefined ? undefined : readAbsent(session, step, missing);
    }
    if (commit.kind !== 'neighbourhood' || commit.value === null) return undefined;
    return (await walkMissingHere(session, commit.viewId)) ?? walkMissing(session, commit.viewId, this.picksAt(commit.parent), names);
  }

  /** The picks in force where a step was made, and those that stand here in the place of one of them. */
  private picksAt(place: string | null): readonly PickSaid[] {
    const { session, views } = this;
    const there = [...foldStateAt(session.log.records, place).values()].flatMap((entry) =>
      entry.kind === 'selection' ? [{ viewId: entry.viewId, columns: entry.clause.fields ?? [entry.clause.field], at: place!, apart: views.get(entry.viewId) }] : [],
    );
    const here = [...views].flatMap(([viewId, apart]) => {
      const clause = session.activeFilters.get(viewId);
      return clause === undefined ? [] : [{ viewId, columns: clauseFields(clause), at: session._cursor!, apart }];
    });
    return [...there, ...here];
  }

  /** What a pick, or the clear of one, misses here: the table of its view, or a column that it names. */
  private missingFor(commit: CommitRecord, viewId: string): AbsentName | undefined {
    const [table, fields] = [tableFor(this.session, viewId), commit.fields ?? [commit.field]];
    for (const { tables, columnsOf } of [this.names, absentHere(this.session)]) {
      const missing = tables.get(table) ?? fields.map((name) => columnsOf(table).get(name)).find((name) => name !== undefined);
      if (missing !== undefined) return missing;
    }
    return undefined;
  }
}

const isAnalysis = ({ viewId }: CommitRecord): boolean => viewId.startsWith(ANALYSIS_VIEW_PREFIX);

/** The views whose pick a commit makes, changes or takes back. */
const viewsPickedBy = (commit: CommitRecord): string[] => keysOf(commit).flatMap((key) => (key.startsWith(PICK) ? [key.slice(PICK.length)] : []));
