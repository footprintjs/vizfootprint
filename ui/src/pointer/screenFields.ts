/** Only the binding fields a host explicitly chooses to share with the model. */
export interface ScreenAxis {
  readonly field?: string;
  readonly xLabel?: string;
  readonly binned?: boolean;
}

export interface ScreenChart {
  readonly viewId: string;
  readonly field: string;
  readonly title: string;
  readonly unit: string;
  /** Publish the field name in measured reads. Off by default. */
  readonly shareField?: boolean;
  /** Human meaning of an x label, which need not equal the backing field. */
  readonly xLabel?: string;
  /** True when each displayed label describes a bin instead of a source value. */
  readonly binned?: boolean;
}

function word(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.length > 160) throw Error('Invalid screen axis');
  return value;
}

/** One allow-list for the projection, receipt copy and changed-metadata test. */
export function axisFields({ field, xLabel, binned }: ScreenAxis): ScreenAxis {
  if (binned !== undefined && typeof binned !== 'boolean') throw Error('Invalid screen axis');
  return {
    ...(field !== undefined && { field: word(field) }),
    ...(xLabel !== undefined && { xLabel: word(xLabel) }),
    ...(binned !== undefined && { binned }),
  };
}
