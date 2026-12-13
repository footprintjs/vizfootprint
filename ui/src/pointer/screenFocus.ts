/** Maximum length of an authorized focus alias or label, in UTF-16 units. */
export const SCREEN_FOCUS_LIMIT = 160;

/** A bounded label supplied by the host for an already authorized view. No row IDs. */
export interface ScreenSubject {
  readonly viewId: string;
  readonly label: string;
  /** An external selection (e.g. a filter pill) uses an alias from focusTables. */
  readonly source?: 'table';
}

export interface ScreenSelection extends ScreenSubject {
  /** Selected source rows, not the number of marks or a value read from a bar. */
  readonly rowCount: number;
}

interface ScreenTarget {
  /** Temporary links supplied only from this measurement, never copied from host labels. */
  readonly chart?: string;
  readonly snapshot?: string;
  readonly mark?: string;
}

export interface ScreenFocus {
  readonly selection: (ScreenSelection & ScreenTarget) | null;
  readonly lastDelivered: (ScreenSubject & ScreenTarget) | null;
}

/** Copy only public fields. Never shorten a label into a different subject. */
function subject(value: ScreenSubject, views: ReadonlySet<string>, tables: ReadonlySet<string>): ScreenSubject {
  const viewId: unknown = Object.getOwnPropertyDescriptor(value, 'viewId')?.value;
  const label: unknown = Object.getOwnPropertyDescriptor(value, 'label')?.value;
  const source = Object.getOwnPropertyDescriptor(value, 'source');
  // An inherited source cannot authorize a chart just because its alias matches.
  if (source ? source.value !== 'table' : 'source' in value) throw Error('View unavailable');
  const allowed = source ? tables : views;
  if (typeof viewId !== 'string' || !viewId.trim() || !allowed.has(viewId) || viewId.length > SCREEN_FOCUS_LIMIT ||
    typeof label !== 'string' || !label.trim() || label.length > SCREEN_FOCUS_LIMIT) throw Error('View unavailable');
  return Object.freeze({ viewId, label, ...(source && { source: 'table' as const }) });
}

/** A selection is a current fact. A retained answer is only a reference for interpretation. */
export function bindFocus(
  read: () => ScreenSelection | null, views: ReadonlySet<string>,
  prior: ScreenSubject | null | undefined, tables: ReadonlySet<string>,
) {
  function capture() {
    const value = read();
    if (value === null) return null;
    const rowCount: unknown = Object.getOwnPropertyDescriptor(value, 'rowCount')?.value;
    if (typeof rowCount !== 'number' || !Number.isSafeInteger(rowCount) || rowCount < 0) throw Error('View unavailable');
    return Object.freeze({ ...subject(value, views, tables), rowCount });
  }
  const selection = capture();
  const lastDelivered = prior && (prior.source ? tables : views).has(prior.viewId) ? prior : null;
  return {
    focus: Object.freeze({ selection, lastDelivered }),
    current() {
      const now = capture();
      return now?.source === selection?.source && now?.viewId === selection?.viewId &&
        now?.label === selection?.label && now?.rowCount === selection?.rowCount;
    },
    delivered(value: ScreenSubject | null = lastDelivered) {
      return value === null ? null : subject(value, views, tables);
    },
  };
}
