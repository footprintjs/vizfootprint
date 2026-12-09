/**
 * THE APP'S MEANING OF AN ACT, SAID RIGHT AFTER THE ACT'S OWN WORDS — what a
 * host's lookup (`WordsOptions.meanings`, `vizfootprint/meaning`) adds to a
 * selection act. It is the app's statement of what the act does to the data,
 * not something the record holds, so it never joins the act's own words: it
 * follows them as its own sentence, `Declared by the app: "…"`, worded by
 * `meaningWords` (the one owner of the label), with the app's words quoted
 * (`./text.ts` · `appWords`) so they have a visible end.
 */
import { meaningWords } from '../../../meaning/words.js';
import { visible } from '../../../name/visible.js';
import { appWords } from './text.js';

/** The lookup a host hands in: a served table (`Meanings`) has it. */
export interface MeaningLookup {
  of(viewId: string, kind: string): unknown;
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> => value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * The lookup as the words use it, from options given as any JSON: the app's
 * words for an act, or `undefined`. Anything that is not an object with an
 * `of` function is no lookup; an answer that is not a meaning labelled
 * `from: 'app'` with text `means` a reader can see is no meaning (`visible`,
 * the rule `readMeanings` refuses a blank meaning by). Each answer's `from`
 * and `means` are read once.
 */
export function readMeaningLookup(given: unknown): (viewId: string, kind: string) => string | undefined {
  if (!isRecord(given) || typeof given['of'] !== 'function') return () => undefined;
  const lookup = given as unknown as MeaningLookup;
  return (viewId, kind) => {
    const meaning: unknown = lookup.of(viewId, kind);
    if (!isRecord(meaning) || meaning['from'] !== 'app') return undefined;
    const means = meaning['means'];
    return visible(means) ? means : undefined;
  };
}

const isMatchBody = (value: unknown): value is { readonly values: readonly unknown[]; readonly exclude?: unknown } =>
  isRecord(value) && Array.isArray(value['values']);

/**
 * Is this the plain keeping form of a kind of act, the one a declared meaning
 * is about? Every kind but a match is; a match is when it names at least one
 * value and does not `exclude` them. A meaning is never attached to the
 * opposite act (keep everything BUT them) or to one that names nothing.
 */
export function keepsPlainly(kind: string, value: unknown): boolean {
  if (kind !== 'match') return true;
  return isMatchBody(value) && value.values.length > 0 && value.exclude !== true;
}

/**
 * The app's meaning after the act's words `words`: `. Declared by the app: "…"`
 * (a single space where the words already end with a full stop), or `''` when
 * the app declared nothing.
 */
export function declaredAfterWords(words: string, means: string | undefined): string {
  if (means === undefined) return '';
  return `${words.endsWith('.') ? ' ' : '. '}${meaningWords({ viewId: '', kind: '', means: appWords(means), from: 'app' })}`;
}
