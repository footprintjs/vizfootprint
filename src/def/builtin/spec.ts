/** What an option must be. Thirteen kinds is all the builtins need. */
export type OptionType = 'string' | 'count' | 'whole' | 'side' | 'columnType' | 'algorithm' | 'names' | 'tree' | 'node' | 'groupBy' | 'measures' | 'pairs' | 'receipt';

/** Which options a kind takes, and what each must be. The validator and the constructor both go by it, so a record the one accepts is a record the other can build. */
export interface BuiltinSpec {
  readonly required: Readonly<Record<string, OptionType>>;
  readonly optional: Readonly<Record<string, OptionType>>;
  /**
   * Anything about this kind the type table cannot say. A formula's
   * `expression` must PARSE, for one, and refusing it here — with the same
   * sentence the grammar would give — is what keeps a mistyped formula a
   * sentence rather than a throw from a factory.
   */
  readonly judge?: (decl: Record<string, unknown>, where: string, problems: string[]) => void;
}
