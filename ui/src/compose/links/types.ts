/** Keys are private to one link set. Numeric keys stay distinct from their string spellings. */
export type RecordKey = string | number;
export type RecordRef = (element: Element | null, events?: Element) => void;

/** One resolved key per counted row. A missing member prevents the entire preview. */
export interface RecordGroup {
  readonly target: string;
  readonly members: readonly (RecordKey | null | undefined)[] | undefined;
  readonly count: number;
}
