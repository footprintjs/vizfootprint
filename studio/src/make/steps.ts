/**
 * THE FOUR STEPS, WITHOUT A SCREEN — the judge, the assembler, and the ceiling.
 *
 * Everything in this file is a pure function over a {@link MakeDraft}. Nothing
 * here imports React, touches a DOM or opens a session, which is what lets a
 * host drive the whole flow headlessly (and lets the suite hold every refusal
 * to its exact sentence without rendering anything).
 *
 * ## The shared rule this file keeps about itself
 *
 * **It states no law the library already states.** Two kinds of judgement live
 * here and they are told apart on purpose:
 *
 *   • the WIZARD's own — a person must declare a role before the wizard will
 *     move on, every channel of a chart must carry a column, a chart needs a
 *     name. These are about the ACT of authoring: they exist because a wizard
 *     that filled a blank in for you would be guessing on your behalf, and the
 *     dashboard would then repeat the guess in every sentence it writes.
 *   • the LIBRARY's — is this a legal `DashboardDef`, and may this column sit
 *     on that channel. Those are not restated here for a moment. The draft is
 *     assembled into a def and handed to `parseDashboardDef`; a binding is
 *     handed to `whatFits`. Whatever they say comes back verbatim, so the
 *     sentence a person reads at step two is the same sentence the build door
 *     would have thrown at them at step four.
 *
 * That split is why `assembleDef` is called by the judge itself: the honest way
 * to ask "would this be refused" is to make the thing and ask.
 */
import { type DashboardDef, parseDashboardDef } from 'vizfootprint/def';
import type { MakeDraft, MakeReading, StepVerdict, MakeStepId } from './types.js';
import { readTable, assembleDef } from './steps/draft.js';
import { MAKE_CHART_KINDS, MAKE_TABLE } from './steps/options.js';
import { misfit } from './steps/proposals.js';
export {
  MAKE_TABLE, MAKE_ANALYSIS_ID, MAKE_CHART_KINDS, MAKE_CHART_KIND_NAMES, MAKE_ENCODING_RULES,
  type AnalysisOption, ANALYSIS_OPTIONS, MAKE_ANALYSES, MEASURED_FINE_ROWS,
  MEASURED_BREAKS_ROWS, MAKE_CEILING_SENTENCE, type CeilingVerdict, ceilingVerdict,
} from './steps/options.js';
export {
  type TableReading, readTable, seedColumns, sniffedTypes, declaredColumn, analysisOf,
  assembleDef, newView, parseStates, absenceOf,
} from './steps/draft.js';
export { fitColumns, fitsForView, misfit, MAKE_PROPOSALS, MAKE_PROPOSAL_KINDS, proposalsFor, viewFromProposal } from './steps/proposals.js';

// ── the judge ───────────────────────────────────────────────────────────────

/** The library's verdict on the draft as a whole, in the library's own sentences. */
function libraryProblems(def: DashboardDef): readonly string[] {
  const parsed = parseDashboardDef(def);
  return parsed.ok ? [] : parsed.problems;
}

/**
 * Step 1: is there a table here at all?
 *
 * A reading IS the answer — the component holds one only when {@link readTable}
 * accepted the text — so the cheap check comes first and the CSV is only walked
 * again when there is nothing to show for it. A host driving this headlessly
 * calls `readTable` itself and passes what it got back.
 */
function judgeData(draft: MakeDraft, reading: MakeReading | null): StepVerdict {
  if (reading !== null) return { ok: true };
  const read = readTable(draft.csv);
  if (!read.ok) return { ok: false, refusals: read.refusals };
  return { ok: false, refusals: ['this table has not been read yet — read it, and this step will show you what arrived'] };
}

/** Step 2: has every column been DECLARED, and does the library accept the declarations? */
function judgeColumns(draft: MakeDraft): StepVerdict {
  const refusals: string[] = [];
  for (const column of draft.columns) {
    if (draft.absence !== null && draft.absence.field === column.name) continue; // its role is derived from the vocabulary
    if (column.role === undefined) {
      refusals.push(
        `"${column.name}" has no declared role — say what it is (an identifier, a dimension or a measure). A column this wizard filled in for you would be a guess the dashboard then repeats in every sentence it writes.`,
      );
    }
  }
  // The library judges the declarations THEMSELVES — the absence vocabulary, the
  // spelling of a role, a label that is not a string — and its sentences come
  // back verbatim. The probe is the draft with everything later stripped off: a
  // def with no views is a legal def, so the only thing under judgement is the
  // `data` this step is about.
  const problems = [...refusals, ...libraryProblems(assembleDef({ ...draft, views: [], analysis: null, title: '', caption: '' }))];
  return problems.length === 0 ? { ok: true } : { ok: false, refusals: problems };
}

/**
 * Step 3: is there a chart, does each one carry a column on every channel it
 * has, and does each of those fit?
 *
 * These are the WIZARD's questions. The definition itself is judged by the door
 * out of this step — `openDesk`, which parses and builds — and its sentences are
 * the library's. Asking the library here as well would judge the same def twice
 * and print whichever answer came first; the honest arrangement is that the
 * step judges what only it knows, and the build door judges the build.
 */
function judgeViews(draft: MakeDraft): StepVerdict {
  const refusals: string[] = [];
  if (draft.views.length === 0) refusals.push('this dashboard has no charts yet — add one, and bind a column to it');
  const seen = new Set<string>();
  for (const view of draft.views) {
    const id = view.id.trim();
    if (id.length === 0) {
      refusals.push('a chart needs a name of its own — every act on it is recorded under that name');
      continue;
    }
    if (seen.has(id)) refusals.push(`two charts are both called "${id}" — a name is what the log calls an act, so it names one chart`);
    seen.add(id);
    for (const channel of MAKE_CHART_KINDS[view.chartKind].channels) {
      const field = view.bindings[channel];
      if (field === undefined || field.length === 0) {
        refusals.push(`"${id}" has nothing on its ${channel} channel — a ${view.chartKind} draws that channel, so it needs a column there`);
        continue;
      }
      const why = misfit(draft, view, channel, field);
      if (why !== null) refusals.push(why);
    }
  }
  return refusals.length === 0 ? { ok: true } : { ok: false, refusals };
}

/**
 * Judge one step. Every step judges before the next may begin, and a refusal is
 * a sentence naming the thing it is about.
 *
 * `desk` is the step a person is ON when the desk is open; there is nothing
 * after it to judge, so it always passes — the judging that mattered happened
 * on the way in (and the last of it is `openDesk`'s), and what happens on the
 * desk is the session's to judge.
 */
export function judgeStep(step: MakeStepId, draft: MakeDraft, reading: MakeReading | null): StepVerdict {
  if (step === 'data') return judgeData(draft, reading);
  if (step === 'columns') return judgeColumns(draft);
  if (step === 'views') return judgeViews(draft);
  return { ok: true };
}

/** The step after this one, or the same step when there is none. The wizard walks forwards; `judgeStep` decides whether it may. */
export const MAKE_STEPS: readonly MakeStepId[] = ['data', 'columns', 'views', 'desk'];

/** An empty draft — a wizard begins with a table name and nothing else. */
export function emptyDraft(): MakeDraft {
  return { table: MAKE_TABLE, csv: '', columns: [], absence: null, views: [], analysis: null, title: '', caption: '' };
}
