/** A bounded label supplied by the host for an already authorized chart. No row IDs. */
export interface ScreenSubject {
  readonly viewId: string;
  readonly label: string;
}

export interface ScreenSelection extends ScreenSubject {
  /** Selected source rows, not the number of marks or a value read from a bar. */
  readonly rowCount: number;
}

export interface ScreenFocus {
  readonly selection: ScreenSelection | null;
  readonly lastDelivered: ScreenSubject | null;
}

/** Copy only public fields. Never shorten a label into a different subject. */
function subject(value: ScreenSubject, admitted: ReadonlySet<string>): ScreenSubject {
  const viewId: unknown = Object.getOwnPropertyDescriptor(value, 'viewId')?.value;
  const label: unknown = Object.getOwnPropertyDescriptor(value, 'label')?.value;
  if (typeof viewId !== 'string' || !admitted.has(viewId) || viewId.length > 160 ||
    typeof label !== 'string' || !label.trim() || label.length > 160) throw Error('View unavailable');
  return Object.freeze({ viewId, label });
}

/** A selection is a current fact. A retained answer is only a reference for interpretation. */
export function bindFocus(read: () => ScreenSelection | null, views: ReadonlySet<string>, prior?: ScreenSubject | null) {
  function capture() {
    const value = read();
    if (value === null) return null;
    const rowCount: unknown = Object.getOwnPropertyDescriptor(value, 'rowCount')?.value;
    if (typeof rowCount !== 'number' || !Number.isSafeInteger(rowCount) || rowCount < 0) throw Error('View unavailable');
    return Object.freeze({ ...subject(value, views), rowCount });
  }
  const selection = capture();
  const lastDelivered = prior && views.has(prior.viewId) ? prior : null;
  return {
    focus: Object.freeze({ selection, lastDelivered }),
    current() {
      const now = capture();
      return now?.viewId === selection?.viewId && now?.label === selection?.label && now?.rowCount === selection?.rowCount;
    },
    delivered(value: ScreenSubject | null = lastDelivered) {
      return value === null ? null : subject(value, views);
    },
  };
}
