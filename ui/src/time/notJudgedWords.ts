/** Name each reported table in the past banner and compact mark, including an unfamiliar reason. */
import { dataReasonOf } from '../adapter/notJudged.js';
import { REASON_WORDS } from '../panels/reasonWords.js';
import type { NotJudgedReport } from '../adapter/types.js';

export function notJudgedSentence({ table, reason }: NotJudgedReport): string {
  const words = `Rows in "${table}" are not judged here: ${REASON_WORDS[dataReasonOf(reason)]}.`;
  return reason === 'data-replaced' || reason === 'version-unknown' ? `${words} The charts show today's rows.` : words;
}
