import type { SearchBox, createPointIndex } from 'vizfootprint/interaction';
import type { MarkPickerOptions, NearbyPick, PickRegion } from 'vizfootprint/selection';

export type { NearbyMark, NearbyPick, PickMode, PickRegion } from 'vizfootprint/selection';
export type NearbyPickById = (markId: string) => boolean;

export interface NearbyPlot extends SearchBox {
  readonly width: number;
  readonly height: number;
}

export interface NearbyInput extends MarkPickerOptions {
  /** Issue a shape against this picture only. Stale commands return false. */
  readonly bindRegion?: (command: ((region: PickRegion) => boolean) | null) => void;
  /** Wire a keyboard command to the current picture. Removed commands always return false. */
  readonly bind?: (pick: NearbyPickById | null) => void;
}

/** The original observer contract keeps the full index and a callable onPick. */
export interface NearbyOptions extends NearbyInput {
  readonly createIndex: typeof createPointIndex;
  readonly onPick: (pick: NearbyPick) => void;
}
