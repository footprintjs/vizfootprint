import { ABSENCE_PRESENT, ABSENCE_UNKNOWN } from '../types.js';
import { isObject } from '../record.js';
import { SILENCE_ARITHMETICS } from '../../data/silence.js';

/**
 * Validate a table's `absence` — one entry, or a LIST of them when silence
 * belongs to a column rather than to the row.
 *
 * A bare object means exactly what it always meant, and every sentence it can
 * earn is byte-identical. A list is the shape the exoplanet demo needed: three
 * value columns, three state columns, three entries, each naming the columns it
 * `governs`. The list's own rules are all one rule — **one column, one owner** —
 * because a column whose silence has two answers has none.
 */
export function validateAbsence(absence: unknown, where: string, problems: string[], fields: Set<string>, declared: ReadonlySet<string> | undefined): void {
  if (Array.isArray(absence)) {
    if (absence.length === 0) {
      problems.push(`${where}, if it is a list, must declare at least one entry — an empty list is a table saying it has an absence vocabulary and then naming none`);
      return;
    }
    absence.forEach((entry, at) => validateAbsenceEntry(entry, `${where}[${at}]`, problems, fields, declared, true));
    judgeGovernedOnce(absence, where, problems);
    judgeGovernsNoStateColumn(absence, where, problems);
    return;
  }
  validateAbsenceEntry(absence, where, problems, fields, declared, false);
}

/** The keys an absence entry may carry — the five of packet J and the two anchor words. */
const ABSENCE_KEYS: ReadonlySet<string> = new Set(['field', 'states', 'present', 'unknown', 'carries', 'governs', 'arithmetic']);

/**
 * The definition's two anchor words, resolved — its own when it named them,
 * the library's defaults when it did not. Every check below that reads an
 * anchor reads THESE, never the constants, so a definition whose word for
 * "reported" is `final` is judged in its own word.
 */
interface AnchorWords {
  readonly present: string;
  readonly unknown: string;
}

/**
 * Validate `AbsenceDecl.present` / `AbsenceDecl.unknown` — the definition's
 * own words for "reported" and "could not tell" — and answer the words the
 * rest of the entry is judged in.
 *
 * Each, if declared, must be a non-empty string; a malformed one is refused and
 * the default stands in for it so the remaining checks still have a word to
 * read. The two may not be ONE word: a row that reported its value and a
 * silence the source could not tell apart cannot share a name, or `carries`
 * and the arithmetic would be reading two laws off one cell.
 */
function validateAnchors(absence: Record<string, unknown>, where: string, problems: string[]): AnchorWords {
  const wordOf = (key: 'present' | 'unknown', fallback: string, meaning: string): string => {
    const w = absence[key];
    if (w === undefined) return fallback;
    if (typeof w === 'string' && w.length > 0) return w;
    problems.push(`${where}.${key}, if declared, must be a non-empty string — this definition's own word for ${meaning} ("${fallback}" when unstated)`);
    return fallback;
  };
  const present = wordOf('present', ABSENCE_PRESENT, 'a row that reported a value');
  const unknown = wordOf('unknown', ABSENCE_UNKNOWN, 'a silence the source could not tell apart');
  if (present === unknown) {
    problems.push(
      `${where}.present and ${where}.unknown may not be the same word ("${present}") — a row that reported a value and a silence the source could not tell apart cannot share one`,
    );
  }
  return { present, unknown };
}

/**
 * Validate ONE `AbsenceDecl` — the STATED absence vocabulary of one set of
 * columns (never inferred). Inert data: a column name and a list of words,
 * echoed verbatim. The one semantic rule: the vocabulary MUST include its word
 * for `unknown`, because a source that cannot tell "feature off" from
 * "collector failed" needs a word for that, or it is forced to lie with one of
 * the others. The vocabulary is the definition's, both anchors included: the
 * words read here are the definition's own (`validateAnchors`), and every
 * sentence quotes them. Collects the declared field into `fields` so the
 * encodings pass can refuse binding it to a numeric channel.
 */
function validateAbsenceEntry(absence: unknown, where: string, problems: string[], fields: Set<string>, declared: ReadonlySet<string> | undefined, inList: boolean): void {
  if (!isObject(absence)) {
    problems.push(`${where}, if present, must be an object { field, states }`);
    return;
  }
  for (const key of Object.keys(absence)) {
    if (!ABSENCE_KEYS.has(key)) problems.push(`${where}: unknown key "${key}"`);
  }
  const field = typeof absence.field === 'string' && absence.field.length > 0 ? absence.field : undefined;
  if (field === undefined) {
    problems.push(`${where}.field must be a non-empty string (the column that carries the state)`);
  } else {
    fields.add(field);
  }
  const anchors = validateAnchors(absence, where, problems);
  validateGoverns(absence.governs, field, where, problems, declared, inList);
  validateArithmetic(absence.arithmetic, anchors, where, problems);
  const states = absence.states;
  if (!Array.isArray(states) || states.length === 0 || states.some((st) => typeof st !== 'string' || st.length === 0)) {
    problems.push(`${where}.states must be a non-empty array of non-empty strings`);
    return;
  }
  if (new Set(states).size !== states.length) problems.push(`${where}.states must not repeat a state`);
  // WHY: the derived-column arithmetic reads this one word to know a row reported a value; a vocabulary without it blanks every cell
  if (!states.includes(anchors.present)) {
    problems.push(
      `${where}.states must include "${anchors.present}" — the word a row uses to say the source reported a value; without it every cell of this table reads as absent`,
    );
  }
  if (!states.includes(anchors.unknown)) {
    problems.push(
      `${where}.states must include "${anchors.unknown}" — a source that cannot tell which silence it saw needs a word for that`,
    );
  }
  validateCarries(absence.carries, states as readonly string[], anchors, where, problems);
}

/**
 * Validate `AbsenceDecl.governs` — the value columns this state column speaks
 * for.
 *
 * Unstated it means "every OTHER column of the table", which is what a bare
 * declaration has always meant; in a LIST it must be stated, because two
 * entries each speaking for every other column are two answers to one
 * question and this door does not pick between them. A named column must be
 * one the table DECLARES (when it declares any), or a typo would quietly
 * govern nothing, and it may never be the entry's own state column — that
 * column speaks for itself, which is what keeps `eq(radius_state, …)` honest
 * on the very row whose radius reads as absent.
 */
function validateGoverns(governs: unknown, field: string | undefined, where: string, problems: string[], declared: ReadonlySet<string> | undefined, inList: boolean): void {
  if (governs === undefined) {
    if (inList) {
      problems.push(
        `${where}.governs must name the value columns this state column speaks for — in a list every entry names its own, because two entries each speaking for "every other column" are two answers to one question`,
      );
    }
    return;
  }
  if (!Array.isArray(governs) || governs.length === 0 || governs.some((c) => typeof c !== 'string' || c.length === 0)) {
    problems.push(`${where}.governs, if present, must be a non-empty array of non-empty strings (the value columns this state column speaks for)`);
    return;
  }
  for (const column of governs as readonly string[]) {
    if (column === field) {
      problems.push(`${where}.governs may not name "${column}" — that is this entry's own state column, and a state column speaks for itself`);
    } else if (declared !== undefined && !declared.has(column)) {
      problems.push(`${where}.governs names "${column}", which this table does not declare in columns — a state column can only speak for a column the table declares`);
    }
  }
}

/** Validate `AbsenceDecl.arithmetic` — the two words of `../../data/silence.ts`, and no third. The sentence quotes the definition's `present` word, since that is what `present-only` reads. */
function validateArithmetic(arithmetic: unknown, anchors: AnchorWords, where: string, problems: string[]): void {
  if (arithmetic === undefined) return;
  if (!(SILENCE_ARITHMETICS as readonly unknown[]).includes(arithmetic)) {
    problems.push(
      `${where}.arithmetic, if present, must be one of ${SILENCE_ARITHMETICS.join('|')} — "present-only" reads exactly "${anchors.present}" (the default, and every total this library has computed), "carried" also reads the states named in carries`,
    );
  }
}

/**
 * ONE COLUMN, ONE OWNER: no two entries may govern the same column.
 *
 * A column governed twice has two answers to "was this reported?", and a reader
 * that picked the first would be picking silently. Refused here so that
 * `../../data/silence.ts`'s first-namer-wins totality rule is never a policy
 * anybody can reach.
 */
function judgeGovernedOnce(entries: readonly unknown[], where: string, problems: string[]): void {
  const owner = new Map<string, { readonly at: number; readonly field: string }>();
  entries.forEach((entry, at) => {
    if (!isObject(entry) || typeof entry.field !== 'string' || !Array.isArray(entry.governs)) return;
    for (const column of entry.governs as readonly unknown[]) {
      if (typeof column !== 'string' || column.length === 0) continue;
      const first = owner.get(column);
      if (first === undefined) owner.set(column, { at, field: entry.field });
      else if (first.at !== at) {
        problems.push(
          `${where}: "${column}" is governed by both entry ${String(first.at)} ("${first.field}") and entry ${String(at)} ("${entry.field}") — one column, one owner: a column whose silence has two answers has none`,
        );
      }
    }
  });
}

/**
 * A STATE COLUMN SPEAKS FOR ITSELF, always: no entry — not even a DIFFERENT
 * one — may name another entry's state column in `governs`.
 *
 * `../../data/silence.ts` · `silenceOfDecl`'s `silenceFor` checks a column against
 * every entry's `field` before it ever looks in a `governs` list (a state
 * column is never governed, not even by another entry that names it — see its
 * own WHY comment). Without this refusal a `governs` naming a sibling's state
 * column would validate cleanly, land in `TableSilence.governed` (the door's
 * own listing of what was NAMED), and then be silently ignored by every
 * reader that asks `silenceFor` — a declaration that looks like it does
 * something and does nothing. `validateGoverns` alone cannot catch this: it
 * judges one entry against its OWN field, not against its siblings'.
 */
function judgeGovernsNoStateColumn(entries: readonly unknown[], where: string, problems: string[]): void {
  const stateFields = new Set(entries.filter((entry): entry is Record<string, unknown> => isObject(entry) && typeof entry.field === 'string').map((entry) => entry.field as string));
  entries.forEach((entry, at) => {
    if (!isObject(entry) || typeof entry.field !== 'string' || !Array.isArray(entry.governs)) return;
    for (const column of entry.governs as readonly unknown[]) {
      // Naming its OWN field is `validateGoverns`'s sentence already — only a SIBLING's state column is new here.
      if (typeof column === 'string' && column !== entry.field && stateFields.has(column)) {
        problems.push(`${where}[${String(at)}].governs may not name "${column}" — that is another entry's state column, and a state column speaks for itself, so this entry's claim on it is silently ignored`);
      }
    }
  });
}

/**
 * Validate `AbsenceDecl.carries` — which of the declared states hold a number
 * ANYWAY, so that the contradiction check (`../../data/absenceContradiction.ts`)
 * does not refuse an honest row: an estimated figure is a figure. Three rules,
 * and each of them is the vocabulary's own honesty: a state that carries a
 * value must be a word this table DECLARES (a word nobody declared would
 * silence-proof a column by a typo); it may not be the definition's `present`
 * word, which is not a silence to begin with; and it may never be its `unknown`
 * word, the word for a silence the source could not tell apart — a source that
 * could not tell which silence it saw cannot also have carried the value. Both
 * anchors are the definition's own (`validateAnchors`), and the sentences quote them.
 */
function validateCarries(carries: unknown, states: readonly string[], anchors: AnchorWords, where: string, problems: string[]): void {
  if (carries === undefined) return;
  if (!Array.isArray(carries) || carries.length === 0 || carries.some((st) => typeof st !== 'string' || st.length === 0)) {
    problems.push(`${where}.carries, if present, must be a non-empty array of non-empty strings (which of the states carry a value)`);
    return;
  }
  for (const state of carries as readonly string[]) {
    if (state === anchors.present) {
      problems.push(`${where}.carries may not name "${anchors.present}" — that is the word for a row that reported its value, not for a silence that carries one`);
    } else if (state === anchors.unknown) {
      problems.push(`${where}.carries may not name "${anchors.unknown}" — a source that could not tell which silence it saw did not carry the value either`);
    } else if (!states.includes(state)) {
      problems.push(`${where}.carries names "${state}", which is not one of this table's states — a state that carries a value must be a word the vocabulary declares`);
    }
  }
}
