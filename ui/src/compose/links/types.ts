/** Keys are private to one link set. Numeric keys stay distinct from their string spellings. */
export type RecordKey = string | number;
export type RecordRef = (element: Element | null, events?: Element) => void;
