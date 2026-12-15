export type Period = string | number;

export interface DataTimeProps<P extends Period = Period> {
  readonly label: string;
  /** Ordered, discrete stops. For example [2018, 2020, 2023]. */
  readonly periods: readonly P[];
  /** The period accepted by the host, including undo and replay. */
  readonly value: P;
  /** A temporary view only. Null ends a preview. */
  readonly onPreview?: (period: P | null) => void;
  /** Route this single request through the dashboard's ordinary selection port. */
  readonly onCommit: (period: P) => void;
  readonly format?: (period: P) => string;
  /** Change when the dataset, authorization or selection scope changes. */
  readonly revision?: string | number;
  readonly disabled?: boolean;
}

/** A slider position must resolve to exactly one named, typed period. */
export function periodScale<P extends Period>({ label, periods, value, format = String, revision, disabled }: DataTimeProps<P>) {
  const at = periods.indexOf(value);
  if (!label.trim() || at < 0 || new Set(periods).size !== periods.length) return null;
  const names: string[] = [];
  for (const period of periods) {
    if (typeof period === 'string' ? !period.trim() : !Number.isFinite(period)) return null;
    const name = format(period).trim();
    if (!name) return null;
    names.push(name);
  }
  if (new Set(names).size !== periods.length) return null;
  const locked = !!disabled || periods.length === 1;
  // A new array or callback with the same stops should not interrupt a drag.
  const scope = JSON.stringify([label, periods, names, at, revision, locked]);
  return { at, names, locked, scope };
}
