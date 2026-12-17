/**
 * A declared absence vocabulary — the one place a table says how it spells
 * "there is no value here, and here is which kind of no value".
 *
 * The four canonical states, in the order every chart and caption should
 * present them:
 *   - `present`        — the thing reported; here it is
 *   - `not-configured` — genuinely absent: the feature is off, there is no policy
 *   - `unavailable`    — we could not check: timeout, auth, collector down
 *   - `unknown`        — the source CANNOT tell the two silences apart
 *
 * `unknown` is the honest state and is REQUIRED in every vocabulary: a
 * collector that writes "analytics unreadable" and "analytics off" as the
 * same bytes must be able to say so, instead of the tool asserting a
 * confident `not-configured` that tells the reader to stop looking.
 *
 * THE VOCABULARY IS THE DEFINITION'S, both anchors included. The two words
 * every reader has an opinion about — the one that means "reported" and the
 * one that means "could not tell" — are the definition's to name
 * ({@link AbsenceDecl.present}, {@link AbsenceDecl.unknown}); the library's
 * words ({@link ABSENCE_PRESENT}, {@link ABSENCE_UNKNOWN}) are the DEFAULT,
 * never the requirement. A source whose own word is `final` or `measured` is
 * not rewritten in ETL to say `present`. A definition naming neither is
 * byte-identical to one written before the two keys existed.
 *
 * Inert declarative data (R12): strings echoed verbatim, never parsed.
 */
export interface AbsenceDecl {
  /** The column that carries the state. */
  readonly field: string;
  /**
   * The vocabulary that column may hold. MUST include this definition's word
   * for "reported" ({@link AbsenceDecl.present}, `present` by default) and its
   * word for "could not tell" ({@link AbsenceDecl.unknown}, `unknown` by default).
   */
  readonly states: readonly string[];
  /**
   * This definition's OWN word for a row that reported a value. Default
   * {@link ABSENCE_PRESENT} (`'present'`).
   *
   * Every reader that asks "did the source report anything?" — the arithmetic
   * (`../../derive/walk.ts`), the contradiction check
   * (`../../data/absenceContradiction.ts`), `arithmetic: 'present-only'` — reads
   * THIS word through the port (`../../data/silence.ts` · `ColumnSilence.present`),
   * never the library's constant. It must be one of `states`, and `carries` may
   * not name it (a row that reported its value is not a silence that carries one).
   *
   * ```ts
   * { field: 'demand_state', present: 'final', unknown: 'unclear', states: ['final', 'estimated', 'unclear'] }
   * ```
   */
  readonly present?: string;
  /**
   * This definition's OWN word for a silence the source could not tell apart.
   * Default {@link ABSENCE_UNKNOWN} (`'unknown'`).
   *
   * It is still the honest state and still REQUIRED in `states`; it still may
   * never carry a value (`carries` may not name it), and it may not be the same
   * word as {@link AbsenceDecl.present}. Same example as above.
   */
  readonly unknown?: string;
  /**
   * Which of those states CARRY a number, besides `present` — because an
   * estimated figure is a figure, and a replaced one is the number the agency
   * published beside the one that was filed. Default NONE: a declaration that
   * says nothing says what every declaration said before this key existed —
   * every state but `present` is a silence.
   *
   * It is read by ONE thing: the contradiction check
   * (`../../data/absenceContradiction.ts`), which refuses a table whose SILENT row
   * holds a number. A state named here is not silent, so its number is not a
   * contradiction. It does NOT by itself move the arithmetic: the walker
   * (`../../derive/walk.ts`) reads exactly `present` unless this entry also says
   * {@link AbsenceDecl.arithmetic} — because "the source put a number here"
   * and "the arithmetic may add it" are two different questions and only the
   * source can answer the first.
   *
   * The definition's `present` word may not be named again (it is not a
   * silence to begin with) and its `unknown` word may never be named at all: it
   * is the word for a silence the source could not tell apart, and a vocabulary
   * that let it hold a value would have no honest word left.
   *
   * ```ts
   * { field: 'demand_state', states: ['present', 'estimated', 'replaced', 'unavailable', 'unknown'], carries: ['estimated', 'replaced'] }
   * ```
   */
  readonly carries?: readonly string[];
  /**
   * The VALUE columns this state column speaks for.
   *
   * ABSENT keeps the meaning this declaration always had: every OTHER column of
   * the table. Named, it speaks for exactly those columns and no others — which
   * is how one table carries three silences (a measured radius, a bounded mass,
   * a period never taken).
   *
   * In the LIST form an entry MUST name it: two entries each claiming "every
   * other column" are two answers to one question, and the def door refuses
   * that rather than pick. One column may be governed by one entry only, and an
   * entry may not govern its own state column (which speaks for itself).
   *
   * ```ts
   * { field: 'radius_state', states: ['present', 'not-measured', 'unknown'], governs: ['pl_rade'] }
   * ```
   */
  readonly governs?: readonly string[];
  /**
   * Whether the ARITHMETIC reads a number a silent state carries. Default
   * `'present-only'`.
   *
   * `'present-only'` reads exactly this definition's `present` word — every
   * total this library has ever computed. `'carried'` opts THIS entry's columns in: a state named in
   * {@link AbsenceDecl.carries} reads as the number its cell holds, so a
   * published bound lands in the sum.
   *
   * It is per entry and never global, because a global switch would silently
   * move every total already computed. A dashboard that wants published
   * estimates inside its sums declares it here, where a reader can see it
   * (`../../derive/README.md` states the law).
   *
   * ```ts
   * { field: 'radius_state', states: ['present', 'upper-bound', 'unknown'], carries: ['upper-bound'], governs: ['pl_rade'], arithmetic: 'carried' }
   * ```
   */
  readonly arithmetic?: 'present-only' | 'carried';
}

/**
 * The canonical absence vocabulary; a table may declare a subset, or its own
 * words for the SILENCES — and, since the two anchors became the definition's
 * ({@link AbsenceDecl.present}, {@link AbsenceDecl.unknown}), its own words for
 * those too. What it must be able to say is ITS word for "reported" and ITS
 * word for "could not tell", and the validator refuses a vocabulary that cannot.
 */
export const ABSENCE_STATES: readonly string[] = Object.freeze(['present', 'not-configured', 'unavailable', 'unknown']);

/**
 * THE DEFAULT word for a row that reported a value — what a definition means
 * when it names no {@link AbsenceDecl.present} of its own, and nothing else.
 * No reader compares to this constant: the adapter (`../../data/silence.ts` ·
 * `silenceOfDecl`) fills `ColumnSilence.present` from the declaration or from
 * here, and every reader reads the port.
 */
export const ABSENCE_PRESENT = 'present';

/**
 * THE DEFAULT word for a silence the source could not tell apart — what a
 * definition means when it names no {@link AbsenceDecl.unknown} of its own.
 * Filled onto `ColumnSilence.unknown` the same way; the validator reads the
 * definition's word, never this one.
 */
export const ABSENCE_UNKNOWN = 'unknown';
