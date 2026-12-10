/** The act the ordered history projects for a commit of the corpus (`./wordsCorpus.coverage.helpers.ts`): its kind read off its namespace and clause kind. */
import type { ActToSay } from './actSentence.js';
import type { CommitWordsInput } from './commitWords.js';

const PREFIXED: readonly (readonly [string, string])[] = [['analysis:', 'analyze'], ['link:', 'link'], ['encoding:', 'reencode'], ['prose:', 'describe'], ['annotation:', 'annotate'], ['layout:', 'navigate']];

export function actOf(c: CommitWordsInput): ActToSay {
  const kind = PREFIXED.find(([prefix]) => c.viewId.startsWith(prefix))?.[1] ?? (c.kind === 'interval' ? 'filter' : 'select');
  return { kind, by: 'user', computedBy: 'user', viewId: c.viewId, field: c.field, value: c.value, ...(c.fields !== undefined ? { fields: c.fields } : {}) };
}
