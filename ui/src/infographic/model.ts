import { holdsLayerMarker } from 'vizfootprint/def';
import { validKey } from '../compose/links/members.js';
import type { RecordKey, RecordRef } from '../compose/links/types.js';
import type { MarkScreen } from '../contract/locate.js';
import { amountText, numberText } from '../primitives/amount.js';

/** A single observed figure. Decoration and comparisons have no record keys of their own. */
interface ObservationProps {
  readonly id: string;
  readonly label: string;
  readonly field: string;
  readonly unit: string;
  readonly value: number | null;
  readonly recordKey: RecordKey;
  readonly selectedKey?: RecordKey | null;
  readonly onSelect?: (key: RecordKey | null) => void;
  readonly screen?: MarkScreen | ((address: string) => MarkScreen | undefined);
  readonly recordRef?: (key: RecordKey) => RecordRef | undefined;
  /** Approved, visible annotation for this observation. Withheld when it cannot be drawn. */
  readonly callout?: string;
}

export interface IconArrayProps extends ObservationProps {
  readonly total: number | null;
  /** Count of equal divisions of the whole, from 1 to 100. Defaults to 10. */
  readonly icons?: number;
  readonly icon?: 'tile' | 'person';
}

export interface HeadlineProps extends ObservationProps {
  readonly comparison?: { readonly label: string; readonly value: number | null; readonly unit: string };
}

interface ArrayPlan {
  readonly total: number;
  readonly icons: number;
  readonly icon: 'tile' | 'person';
}
interface Reading {
  readonly value: number;
  readonly amount: string;
  readonly array?: ArrayPlan;
  readonly comparison?: string;
}

function compare(value: number, { unit, comparison }: HeadlineProps) {
  if (!comparison) return;
  const { value: other, label } = comparison;
  if (comparison.unit !== unit) return 'Comparison unavailable. Units differ.';
  if (!label.trim() || other === null || !Number.isFinite(other)) return 'Comparison unavailable.';
  const direction = value > other ? 'Above' : value < other ? 'Below' : 'Equal to';
  return direction + ' ' + label + ' (' + amountText(other, unit) + ').';
}

export type Figure = { kind: 'array'; props: IconArrayProps } | { kind: 'headline'; props: HeadlineProps };

export function reading({ props, kind }: Figure): Reading | string {
  const { id, label, field, unit, value, recordKey } = props;
  if (!id.trim() || id.length > 160 || holdsLayerMarker(id) || !label.trim() || !field.trim() || !unit.trim())
    throw new Error('Supply a valid view ID, label, field and unit.');
  if (!validKey(recordKey) || value === null || !Number.isFinite(value)) return 'Value unavailable.';
  if (kind === 'headline') return { value, amount: amountText(value, unit), comparison: compare(value, props) };

  const { total, icons = 10, icon = 'tile' } = props;
  if (total === null || !Number.isFinite(total) || total <= 0) return 'A positive total is required.';
  if (value < 0 || value > total) return 'The value is outside the total.';
  if (!Number.isInteger(icons) || icons < 1 || icons > 100 || (icon !== 'tile' && icon !== 'person'))
    return 'Use 1 to 100 tiles or person icons.';
  return { value, amount: numberText(value) + ' of ' + amountText(total, unit), array: { total, icons, icon } };
}

/** Each division is a share of the whole. Multiply before division where safe
 * so 29 of 100 tiles is exactly 29, even though 0.29 * 100 undershoots. */
export function filledWidths(value: number, { icons, total }: ArrayPlan) {
  const scaled = value * icons;
  const count = Number.isFinite(scaled) ? scaled / total : value / total * icons;
  return Array.from({ length: icons }, (_, index) => Math.max(0, Math.min(1, count - index)));
}
