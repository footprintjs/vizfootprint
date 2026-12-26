/** What an option of a record may have to be. `json` is any JSON data, for an option that its kind judges by itself (`OptionsTaken.judge`). */
export const OPTION_TYPES = ['string', 'count', 'whole', 'side', 'columnType', 'algorithm', 'names', 'tree', 'node', 'groupBy', 'measures', 'pairs', 'receipt', 'json'] as const;
export type OptionType = (typeof OPTION_TYPES)[number];

/**
 * Which options a kind takes, and what each must be. The validator and the constructor both go by it, so a record the one accepts
 * is a record the other can build. Every record may also carry an `id`.
 */
export interface OptionsTaken {
  readonly required: Readonly<Record<string, OptionType>>;
  readonly optional: Readonly<Record<string, OptionType>>;
  /**
   * Anything about this kind the type table cannot say. A formula's
   * `expression` must PARSE, for one, and refusing it here — with the same
   * sentence the grammar would give — is what keeps a mistyped formula a
   * sentence rather than a throw from a factory.
   *
   * It answers at once and only reads the record. One that a page wrote is held to both (`./brought/judgeRecord.ts`).
   */
  readonly judge?: (decl: Record<string, unknown>, where: string, problems: string[]) => void;
}
