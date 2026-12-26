import type { OutputChannel } from '../../analysis/types.js';
import type { Expr, Measure } from '../../derive/types.js';
import type { RelationEdge } from '../types.js';
import type { BuiltinAnalysisContext } from './context.js';
import type { BuiltinAnalysisDecl } from './names.js';
import type { OptionsTaken } from './spec.js';

/** What an act of a record reads. */
export interface ColumnsRead {
  /** On its own table: what its analysis declares (`AnalysisDef.inputs`), in that order. */
  readonly own: readonly string[];
  /** The other table it reads (`AnalysisDef.reads`), and the columns there: an analysis declares only the name of that table. */
  readonly beside?: { readonly table: string; readonly columns: readonly string[] };
}

/** A table that an act cuts: its name, the columns it is grouped by, and the measures that follow them. */
export interface TableCut {
  readonly name: string;
  readonly groupBy: readonly string[];
  readonly measures: readonly Measure[];
  readonly where?: Expr;
}

/** The words that a sentence of the history has for a kind (`../../session/orderedHistory/sentence/addedColumn.ts`): it cuts long text and long lists by its own rule. */
export interface HistoryWords {
  text(value: string): string;
  list(parts: readonly string[]): string;
  /** ` (its receipt: …)`, or `''` for a record without one. */
  receipt(): string;
}

/**
 * WHAT A RECORD OF ONE KIND OF CALCULATION SAYS, without running it. Everybody who has to know something about a kind asks
 * its object here, and never its name. How an act of it is made stands apart (`./factory.ts`), because a saved session is read
 * by people who run nothing (`../../record/`).
 *
 * A part that a kind leaves out is a question it has nothing to say to. A kind that lands columns has to say which of them
 * its record names, because those are held for it: one whose record names none says that.
 */
export type KindFacts<R extends { readonly builtin: string } = BuiltinAnalysisDecl> = LandsColumns<R> | LandsTable<R> | LandsOther<R>;

interface LandsColumns<R extends { readonly builtin: string }> extends Facts<R> {
  readonly lands: 'columns';
  /**
   * The columns that the RECORD names, before anything runs: these are held for it (`../../session/names/rule.ts`). `all` where
   * no default and no relation can add another. Also asked of a record read as JSON, so it takes what is there.
   */
  names(record: R): { readonly columns: readonly string[]; readonly all: boolean };
  /** Every column that an act lands, its defaults among them, where that is more than the record names. */
  columns?(record: R, relations: readonly RelationEdge[]): readonly string[];
  readonly cuts?: undefined;
}

interface LandsTable<R extends { readonly builtin: string }> extends Facts<R> {
  readonly lands: 'table';
  /** The table it cuts, for a kind that lands one of its own. Also asked of a record read as JSON, so nothing in it is certain. */
  cuts?(record: R): TableCut;
  readonly names?: undefined;
  readonly columns?: undefined;
}

interface LandsOther<R extends { readonly builtin: string }> extends Facts<R> {
  readonly lands: Exclude<OutputChannel, 'columns' | 'table'>;
  readonly names?: undefined;
  readonly columns?: undefined;
  readonly cuts?: undefined;
}

interface Facts<R extends { readonly builtin: string }> {
  /** The word on a record. Saved sessions carry it, so it never changes. */
  readonly builtin: R['builtin'];
  /** The channel that its answer comes on. Its analysis says so too (`AnalysisDef.produces`), and a test holds the two together. */
  readonly lands: OutputChannel;
  /** The options it takes, and what each must be. */
  readonly takes: OptionsTaken;
  reads(record: R, context: BuiltinAnalysisContext): ColumnsRead;

  /** The table that its columns are for where a record names none. Left out: `data`. */
  readonly ownTable?: string;

  /**
   * The record with what this dashboard settles for it written in (`./factory.ts` · `settledRecord`). Left out: a record that lands
   * columns and may leave its table out gets the one that its act reads, where the dashboard has settled one. It only fills in what
   * a record leaves out: it is asked again for its own answer when a saved session is opened, and a kind of the page is held to that.
   */
  settled?(record: R, context: BuiltinAnalysisContext): R;
  /** Its answer leaves out the cells that a table calls missing: those of the table it names, else of the one its act reads. So it is made again for a table with other words for them; leaving them out is up to how it is made. */
  readonly keepsAbsence?: true;
  /** Why this record is more than a table with so many rows can take, or `undefined`. Asked for an assistant's act. */
  tooLarge?(record: R, rows: number): string | undefined;
  /** How the column that it adds was made, as the history says it after the column's name. Asked for a record with the text `name`, the column it adds. */
  madeOf?(record: Readonly<Record<string, unknown>>, say: HistoryWords): string;
}
