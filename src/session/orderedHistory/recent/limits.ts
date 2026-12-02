export const recentScanLimit = 256;
export const recentRowLimit = 20;
export const recentByteLimit = 8192;

export interface RecentWork {
  inspected: number;
  projected: number;
  valueSlots: number;
  members: number;
  rawValueUnits: number;
  rawMetadataUnits: number;
  escapeUnits: number;
  scratchBytes: number;
  wireBytes: number;
}

export function recentWork(): RecentWork {
  return {
    inspected: 0, projected: 0, valueSlots: 0, members: 0,
    rawValueUnits: 0, rawMetadataUnits: 0, escapeUnits: 0, scratchBytes: 0, wireBytes: 0,
  };
}
