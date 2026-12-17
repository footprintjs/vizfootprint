import type { CSSProperties } from 'react';
import type { ChartData } from 'vizfootprint/dashboard-charts';
import { groupList } from 'vizfootprint/def';
import { groupColor, slateLight } from 'vizfootprint/ui';
import type { DashboardPlotOptions } from './DashboardPlot.js';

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

// The panel keeps first-seen row order. The plot assigns hues in groupList order.
export function panelColor(groups: readonly string[], colorOf: DashboardPlotOptions['colorOf']) {
  const names = groupList(groups);
  return (group?: string, category?: string) => {
    if (group !== undefined) return groupColor(names, group, colorOf, slateLight.colors);
    // An ungrouped bar takes a category override. A plain bin has no category.
    if (category !== undefined && colorOf) return colorOf(category);
    return 'var(--vzf-brand, #7c5cff)';
  };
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
