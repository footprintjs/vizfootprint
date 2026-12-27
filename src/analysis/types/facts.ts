/** WHAT AN ANALYSIS SAYS OF ITSELF before it runs. A session reads this and nothing else of how it is made. */
import type { ColumnInfo, NamedColumn } from '../../data/types.js';
import type { InputBinding } from './declared.js';
import type { AnalysisOutput, HonestyDecl } from './output.js';

export interface AnalysisFacts<O extends AnalysisOutput = AnalysisOutput> {
  /** The name that its tests go under in the error ledger. Left out: the id that it is declared under. */
  readonly id?: string;
  /**
   * Which columns/params the analysis reads ON THE TABLE IT RUNS OVER (docs +
   * slice read-set hint). The columns of a `reads` table are NOT declared here
   * — only that table's NAME is, in `reads`, and the session's provenance
   * carries its selection commits.
   */
  readonly inputs: readonly InputBinding[];
  /**
   * The tables this analysis reads BESIDE the one it runs over — a layout on
   * `nodes` that needs `edges`, an analysis on `edges` that needs `nodes`.
   *
   * Declarative and inert here; the permission is asked for at the door. A
   * table named here must be a declared table AND joined to the analysis's own
   * table by a declared relation, in either direction — the relation IS the
   * permission (`../../def/README.md`, "Relations"), and `declareAnalysis` refuses
   * in a sentence when there is none. Absent means what it always meant: the
   * analysis reads one table.
   */
  readonly reads?: readonly string[];
  /** The output CHANNEL this analysis re-enters through (R11 discriminant). */
  readonly produces: O['as'];
  /** Refuse provider-capped input before running an analysis that claims population completeness. */
  readonly requiresCompleteInput?: boolean;
  /**
   * Judge this analysis against the TABLE it is about to read, before a row
   * moves — one sentence per problem, an empty list for "nothing to say", and
   * never a throw.
   *
   * It sees only the table's COLUMNS, their names and the types the engine
   * settled on, and reports that the analysis was declared over something this
   * table does not have. A refusal, in words, before the act exists; the
   * session files it as an ordinary `guard-failed` gap and lands no commit.
   * (`AnalysisDef.precheck` is the other gate before a run, and sees the rows.)
   *
   * Optional, and almost every analysis wants nothing here: an analysis a
   * developer wrote names its columns in TypeScript and is judged when the
   * dashboard is built. The one that needs it is the one whose read-set was
   * typed in by a person (`formulaAnalysis`).
   */
  judgeTable?(table: string, columns: readonly ColumnInfo[]): readonly string[];
  /**
   * {@link judgeTable}'s twin, asked once for each table `reads` names. A table without rows may show no columns: the
   * names its definition declares stand in without a `type`, and the list is empty when there are none (`../README.md`).
   */
  judgeRelated?(table: string, columns: readonly NamedColumn[]): readonly string[];
  /**
   * Which gap taxonomy this analysis's own refusals belong to.
   *
   * Inert data, and the only thing an analysis may say about the LEDGER: the
   * session reads it when it files a refusal about this analysis, so a declared
   * column's refusals land as `derive-invalid` / `derive-source-refused` rather
   * than the general `guard-failed` / `needs-backend-data`. An agent that gets
   * one back can tell "edit the tree" from "open the source" without reading
   * the sentence.
   *
   * Absent — every hand-written analysis — means the general codes, which is
   * what every analysis in this folder still files. A word this session does
   * not know is the general codes too: the def is a boundary, and a taxonomy
   * nobody can file is not one.
   */
  readonly refusalTaxonomy?: 'derive';
  /** Optional honesty declaration (R14). */
  readonly honesty?: HonestyDecl;
}
