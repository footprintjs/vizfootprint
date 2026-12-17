import type { CommitRecord } from '../../../../log/index.js';
import { type Words, wordsFor } from '../text.js';

/** How a sentence prints text that came from outside. */
export type Text = (text: string) => string;

/** Text exactly as it came: the chip's strategy, which React escapes when it draws. */
export const asGiven: Text = (text) => text;

/**
 * What the words of one commit read: its clause kind, the column it names, its
 * value, the pair of a two-column kind, and what a clear of several selections
 * cleared (`clears`, on that one commit only).
 */
export type CommitWordsInput = Pick<CommitRecord, 'viewId' | 'kind' | 'field' | 'value'> & { readonly fields?: readonly [string, string]; readonly clears?: CommitRecord['clears'] };

/**
 * The general words for a value that is there but that these words do not
 * recognise: a missing or malformed value of any kind. Never a raw dump of it,
 * and never "cleared" — "cleared" is said only for the record's clear shape, a
 * `null` value.
 */
export const VALUE_NOT_SAID = 'a value these words cannot say';

/** The words for a column name that is not text. */
const COLUMN_NOT_NAMED = 'a column these words cannot name';

export const CLEARED = '(cleared)';

/** The field an analysis act lands under (`../../namespaces.ts` · `ANALYSIS_FIELD`, spelled here so this folder reads no session module). */
export const ANALYSIS_FIELD = '__analysis__';

/** The one-column clause kinds a `null` value clears (the two-column kinds clear their own way). */
export const ONE_COLUMN_KINDS: ReadonlySet<unknown> = new Set(['point', 'interval', 'match']);

/**
 * Every exported function here takes any JSON value for every argument: an
 * input that is not an object reads as one with no fields, and a strategy that
 * is not a function prints text as given.
 */
export const fieldsOf = (c: unknown): Readonly<Record<string, unknown>> => (c !== null && typeof c === 'object' && !Array.isArray(c) ? c as Record<string, unknown> : {});
/** The caller's strategy as the words use it (`./text.ts`): every piece of outside text through it exactly once. */
export const strategy = (text: unknown): Words => wordsFor(typeof text === 'function' ? text as Text : asGiven);
export const columnWords = (field: unknown, text: Text): string => (typeof field === 'string' ? text(field) : COLUMN_NOT_NAMED);
