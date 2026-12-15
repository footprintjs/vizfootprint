import type { SpatialPoint, SpatialRequest } from '../spatial/index.js';

export interface SpatialBrushProps {
  readonly width: number;
  readonly height: number;
  /** Map plot pixels back to source coordinates. Supply a new revision for a different transform. */
  readonly invert: (svg: SpatialPoint) => SpatialPoint;
  readonly coordinates: SpatialRequest['coordinates'];
  readonly layers: readonly string[];
  readonly predicate: SpatialRequest['predicate'];
  readonly revision: string;
  readonly onApply: (request: SpatialRequest) => void;
}

export type Tool = SpatialRequest['shape']['kind'];
