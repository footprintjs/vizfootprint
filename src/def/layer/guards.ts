import type { MintedTable } from '../builtinAnalyses.js';

export const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

export const hasOwn = (record: Record<string, unknown>, key: string): boolean => Object.prototype.hasOwnProperty.call(record, key);

/** No declared analysis mints a table — the shared empty answer, so a caller with no def to read passes nothing. */
export const NOTHING_MINTED: ReadonlyMap<string, MintedTable> = new Map();
