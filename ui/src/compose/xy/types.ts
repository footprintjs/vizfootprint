import type { ReactElement } from 'react';
import type { createGeometryIndex, Point } from 'vizfootprint/interaction';
import type { RecordKey } from '../links/types.js';
import type { Domain } from '../model.js';
import type { LayerProps, PlotProps, RuleProps } from '../parts.js';

export interface XYHit {
  readonly kind: 'line' | 'ribbon' | 'point';
  readonly keys: readonly RecordKey[];
}
export type XYQuery = (at: Point) => readonly XYHit[];

export interface XYPlotProps extends Omit<PlotProps, 'domain' | 'children'>, Pick<LayerProps, 'onSelect' | 'selectedKey' | 'unit'> {
  /** Finite numeric fields. Rows must be in strictly increasing x order. */
  readonly x: string;
  readonly y: string;
  /** The limits must enclose the estimate. A missing or excluded row breaks both paths. */
  readonly ribbon: { readonly low: string; readonly high: string; readonly label: string };
  readonly domain?: { readonly x?: Domain; readonly y?: Domain };
  readonly guide?: RuleProps;
  /** Optional visible SVG shape centered at the origin. The plot owns the target and its name. */
  readonly glyph?: (point: { x: number; y: number; low: number; high: number; selected: boolean }) => ReactElement;
  readonly onHit?: (hit: XYHit) => void;
  /** Index the line and interval pieces in plot SVG units. Points (including custom glyphs) use native SVG hits. */
  readonly edges?: { readonly createIndex: typeof createGeometryIndex; readonly bind: (query: XYQuery | null) => void };
}
