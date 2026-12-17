/** The subject-independent half of a prose record's staleness world at the cursor. */
export interface ProseWorldNow {
  readonly filters: Readonly<Record<string, unknown>>;
  readonly columns: Set<string>;
  readonly analyses: Set<string>;
}
