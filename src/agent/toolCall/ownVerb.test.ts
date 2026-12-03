/**
 * The second lock on the audit's finding, tested on its own.
 *
 * The first lock (`../toolArguments`) refuses the audit's two inputs before
 * they get here, so through the port the two locks cannot be told apart. These
 * tests call the builders the port calls, with the inputs the first lock would
 * have refused: with that lock removed, this is what stops a `verb` among the
 * caller's arguments from choosing the act.
 */
import { describe, expect, it } from 'vitest';
import { analyzeArguments, bookmarkArguments, forkArguments } from './ownVerb.js';
import { actionBuilder } from './action.js';

describe('a one-verb tool hands `dispatch` its own verb and the arguments it lists, by name', () => {
  it('the audit\'s bookmark input is a bookmark and nothing else', () => {
    const sent = { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', label: 'x' };
    expect(bookmarkArguments(sent)).toEqual({ verb: 'bookmark', label: 'x' });
    expect(actionBuilder('agent')(bookmarkArguments(sent))).toEqual({ verb: 'bookmark', label: 'x', cause: { requestedBy: 'agent', computedBy: 'agent' } });
  });

  it('the audit\'s fork input is a fork with no commit to start from, which `dispatch` refuses', () => {
    const sent = { verb: 'annotate', target: 'bar', note: 'hi' };
    expect(forkArguments(sent)).toEqual({ verb: 'fork', fromCommitId: undefined });
    expect(actionBuilder('agent')(forkArguments(sent))).toEqual({ error: 'fork requires a string fromCommitId' });
  });

  it('hands on `intent` when the caller sent one, and no other name', () => {
    expect(forkArguments({ fromCommitId: 's1', intent: 'try another way', asOf: 'p1', verb: 'select' })).toEqual({ verb: 'fork', fromCommitId: 's1', intent: 'try another way' });
    expect(bookmarkArguments({ label: 'here', intent: undefined, asOf: 'p1' })).toEqual({ verb: 'bookmark', label: 'here' });
    expect(bookmarkArguments({ label: 'here', intent: 'mark this', verb: 'select' })).toEqual({ verb: 'bookmark', label: 'here', intent: 'mark this' });
  });

  it('`declare_analysis` is the verb `analyze` with its `analysisId` and `intent`, and no other name', () => {
    expect(analyzeArguments({ analysisId: 'correlation', verb: 'select', viewId: 'bar' })).toEqual({ verb: 'analyze', analysisId: 'correlation' });
    expect(analyzeArguments({ analysisId: 'correlation', intent: 'check the trend' })).toEqual({ verb: 'analyze', analysisId: 'correlation', intent: 'check the trend' });
  });
});
