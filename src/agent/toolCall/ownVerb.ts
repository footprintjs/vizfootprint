/**
 * `fork`, `bookmark` and `declare_analysis` are one `dispatch` verb each. What
 * such a tool hands to `dispatch` is its own verb and the arguments it lists,
 * each read BY NAME. The caller's arguments are never spread into it: a spread
 * once let a `verb` among them replace the tool's own, so `bookmark` could
 * land a selection.
 */
import { isBuiltinRecord, type BuiltinAnalysisDecl } from '../../def/index.js';

type Arguments = Record<string, unknown>;

const intentOf = (args: Arguments): Arguments => (args['intent'] !== undefined ? { intent: args['intent'] } : {});

export const forkArguments = (args: Arguments): Arguments => ({ verb: 'fork', fromCommitId: args['fromCommitId'], ...intentOf(args) });

export const bookmarkArguments = (args: Arguments): Arguments => ({ verb: 'bookmark', label: args['label'], ...intentOf(args) });

export const analyzeArguments = (args: Arguments): Arguments => ({ verb: 'analyze', analysisId: args['analysisId'], ...intentOf(args) });

/** What `declare_analysis` adds to its `analyze` act beyond the dispatch verb's own names: a record it declares, and the table it reads. */
export interface AnalyzeDeclaration {
  readonly def?: BuiltinAnalysisDecl;
  readonly table?: string;
}

/**
 * `def` and `table`, read BY NAME from a `declare_analysis` call. A declaration
 * an agent brings is DATA — a builtin record, judged afterwards by the
 * session's own validator — so anything else is refused here in words, and
 * code never crosses this door. The `dispatch` tool's `analyze` verb does not
 * read either name: declaring is this tool's job.
 */
export function analyzeDeclaration(args: Arguments): AnalyzeDeclaration | { readonly error: string } {
  const { def, table } = args;
  if (def !== undefined && !isBuiltinRecord(def)) return { error: 'declare_analysis.def, if given, must be a builtin record { builtin, … } — a declaration as data' };
  if (table !== undefined && (typeof table !== 'string' || table.length === 0)) return { error: 'declare_analysis.table, if given, must be a non-empty table name' };
  return { ...(def !== undefined ? { def } : {}), ...(table !== undefined ? { table } : {}) };
}

