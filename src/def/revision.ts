/**
 * THE DEFINITION'S REVISION — one short string that says *which* definition a
 * dashboard was built from.
 *
 * A served answer states what it was true as of, and half of that is the data
 * (each source vouches for its own version) and half is the DECLARATION: the
 * views, the columns, the links, the rules, the analyses. A reader holding a
 * cached part needs one value to compare before trusting it, and a restore
 * needs one to tell whether a checkpoint belongs to the dashboard it is
 * restored onto.
 *
 * It is computed ONCE, at build, over the validated def, before anything is
 * opened, and frozen with the dashboard. WHAT IT IS: the library's one content
 * name of kind `revision` (`../name/README.md`): `r-sha256:` and 64 lowercase
 * hex, the SHA-256 of `vizfootprint:revision`, one zero byte and the def's
 * canonical text as a DEFINITION is read (`canonicalDefinitionText`). Two
 * different definitions sharing a revision would take a SHA-256 collision,
 * about 2^128 tries, so a party who writes one text of a def (a title, a label,
 * a cell of an inline row) cannot choose it to match another def's revision.
 * A revision proves a definition only to a reader who computes it again from
 * the def it holds; a revision taken on someone's word is only that word.
 *
 * **What it cannot cover, stated rather than hidden.** A `DashboardDef` may
 * carry an analysis as a FUNCTION (a module, or a raw def with a `run`). A
 * function is not data and cannot be digested — its body could change with
 * nothing in the text moving — so a function contributes only its name, as
 * `[function "<name>"]`, a token no string and no other value can spell. Two
 * defs that differ only inside an analysis function's body carry the same
 * revision, and the honest reading of `revision` is therefore *"the
 * declaration, as far as the declaration is data"*. An analysis declared as a
 * builtin RECORD (`{ builtin: 'formula', … }`) is data all the way down and is
 * covered completely — the same asymmetry `AnalysisAct.def` already draws, for
 * the same reason. An inline resource's bytes are covered byte for byte, as
 * hex.
 *
 * **A def with no revision is refused.** A value with no canonical text (a
 * `Map`, a class instance, a bigint, a symbol, a cycle, bytes that are not a
 * `Uint8Array`), or a def whose text would pass the canonical text's ceiling,
 * is refused at build with the sentence that names its path, as one problem of
 * a {@link DashboardDefError}.
 *
 * **An earlier revision.** A library of version 3 wrote `r-<8 hex>`, a 32-bit
 * check that ten characters chosen in one title could match. Such a revision is
 * never compared with a revision of this form and never read as one:
 * {@link isEarlierRevision} knows it, and each place that reads a stored
 * revision refuses it in a sentence that says it was written by 3.x.
 */
import { canonicalDefinitionText, contentNameOfText, type ObserveNamedBytes } from '../name/index.js';
import type { DashboardDef } from './types.js';
import { DashboardDefError } from './validate.js';

/** The prefix a revision carries, so a reader can tell it from an `asOf` (`o-…`), a commit id (`s7`) or an answer name (`a-…`). */
export const REVISION_PREFIX = 'r-';

/**
 * The revision of a definition — computed once at build and frozen onto the
 * {@link Dashboard}. Throws a {@link DashboardDefError} with one problem, the
 * canonical text's own sentence, when the def has no canonical text.
 */
export function defRevision(def: DashboardDef, observeBytes?: ObserveNamedBytes): string {
  let text: string;
  try {
    text = canonicalDefinitionText(def, observeBytes);
  } catch (refusal) {
    // the canonical text throws only its own TypeError or RangeError, each a sentence that names the path
    throw new DashboardDefError([(refusal as Error).message]);
  }
  return contentNameOfText('revision', text);
}

/** Is this value a revision as {@link defRevision} writes one? Exactly 73 characters, so a long string is not read to its end. */
export const isRevision = (value: unknown): value is string => typeof value === 'string' && /^r-sha256:[0-9a-f]{64}$/.test(value);

/**
 * Is this value a revision as a library of version 3 wrote one, `r-<8 lowercase hex>`?
 * A read position (`r-` and a UUID) is not: the pattern ends after the eight digits.
 */
export const isEarlierRevision = (value: unknown): value is string => typeof value === 'string' && /^r-[0-9a-f]{8}$/.test(value);
