import type { CSSProperties } from 'react';
import type { ChartData } from 'vizfootprint/dashboard-charts';

type Field = Extract<ChartData, { goal: 'compare' }>['measure'];

export function fieldName(field: Field): string {
  return (field.label ?? field.field) + (field.unit ? ` (${field.unit})` : '');
}

export const ink = 'var(--vzf-ink, #101826)';
export const secondary = 'var(--vzf-ink-soft, #4a5768)';
export const line = '1px solid var(--vzf-line, #dbe2ec)';
export const paper = 'var(--vzf-surface, #fff)';
export const wash = 'var(--vzf-surface-2, #eef2f7)';
export const table: CSSProperties = {
  width: '100%', borderSpacing: 0, textAlign: 'start', fontVariantNumeric: 'tabular-nums', fontSize: 13,
};
export const header: CSSProperties = {
  padding: '6px 4px', fontSize: 12, color: secondary, fontWeight: 600, borderBottom: line,
};

// A mark's hue is redundant. Every group is also named in the accompanying text.
const swatches = [
  'var(--vzf-group-blue, #257de0)', 'var(--vzf-group-orange, #f47230)',
  'var(--vzf-group-aqua, #00b894)', 'var(--vzf-group-violet, #6a4ce2)',
  'var(--vzf-group-magenta, #ee7fac)', 'var(--vzf-group-green, #008a17)',
  'var(--vzf-group-yellow, #f2a600)', 'var(--vzf-group-red, #ec4647)',
];

export function colour(groups: readonly string[], group?: string): string {
  return group === undefined ? 'var(--vzf-brand-deep, #5b3fd6)' : swatches[groups.indexOf(group)]!;
}

// Keep small values significant, and use one rounding policy across the panel.
// If rounding makes distinct values look equal, keep the exact values for that group.
export function displayValues(values: readonly number[]): Map<number, number> {
  const groups = new Map<number, Set<number>>();
  for (const value of values) {
    const rounded = Number(Math.abs(value) < 1 ? value.toPrecision(3) : value.toFixed(3));
    if (!groups.has(rounded)) groups.set(rounded, new Set());
    groups.get(rounded)!.add(value);
  }
  const labels = new Map<number, number>();
  for (const [rounded, originals] of groups) {
    for (const value of originals) labels.set(value, originals.size === 1 ? rounded : value);
  }
  return labels;
}
