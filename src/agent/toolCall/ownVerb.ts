/**
 * `fork`, `bookmark` and `declare_analysis` are one `dispatch` verb each. What
 * such a tool hands to `dispatch` is its own verb and the arguments it lists,
 * each read BY NAME. The caller's arguments are never spread into it: a spread
 * once let a `verb` among them replace the tool's own, so `bookmark` could
 * land a selection.
 */
type Arguments = Record<string, unknown>;

const intentOf = (args: Arguments): Arguments => (args['intent'] !== undefined ? { intent: args['intent'] } : {});

export const forkArguments = (args: Arguments): Arguments => ({ verb: 'fork', fromCommitId: args['fromCommitId'], ...intentOf(args) });

export const bookmarkArguments = (args: Arguments): Arguments => ({ verb: 'bookmark', label: args['label'], ...intentOf(args) });

export const analyzeArguments = (args: Arguments): Arguments => ({ verb: 'analyze', analysisId: args['analysisId'], ...intentOf(args) });
