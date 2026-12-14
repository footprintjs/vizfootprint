// Trusted server configuration must match the mounted reader. Keep one base
// per viewer, conversation, grant and dataset. A scope change starts over.
import {
  CHART_DESCRIPTION_KEYS, applyDashboardUpdate, applyMeasurementUpdate, measuredInstructions,
  checkFindingArgs, screenFindingHandoff, screenFindingNotice, vizScreenToolsMenu,
} from 'vizfootprint-ui/screen';

export function screenForServer() {
  return {
    tools: vizScreenToolsMenu({ pages: true, pairedPoints: true }),
    system: measuredInstructions({ onePointPerMessage: true, pointBeforeAnswer: true, pairedPoints: true, focus: true }),
    // The host first authenticates the sender and validates the JSON schema,
    // including field types, sizes, literal values and the permitted views.
    // Discard the previous measurements on undefined. A description alone
    // cannot identify which mark should receive a pointer.
    rebuildMeasurements: applyMeasurementUpdate,
    // Optional two-agent flow. The page confirms current scope before
    // pointing. Recheck access before starting an independent analysis.
    checkFindingArgs,
    screenFindingHandoff,
    screenFindingNotice,
    rebuild(previous, authorizedPacket) {
      const snapshot = applyDashboardUpdate(previous, authorizedPacket);
      if (!snapshot) return undefined;
      const allowed = new Set(CHART_DESCRIPTION_KEYS);
      if (snapshot.charts.some(chart => Object.keys(chart).some(key => !allowed.has(key)))) return undefined;
      return snapshot;
    },
  };
}
