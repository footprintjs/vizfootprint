import { applyDashboardUpdate } from 'vizfootprint/ui/screen';

// The receiver has already bound this chain to one viewer and authorized the contents.
export function applyUpdate(prior, packet) {
  const snapshot = applyDashboardUpdate(prior, packet);
  if (!snapshot) throw Error('Need a full snapshot');
  return { ...snapshot, kind: 'full' };
}
