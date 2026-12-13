import type { PendingChart } from 'vizfootprint/dashboard-charts';
import { ink, line, paper, wash } from './marks.js';

export interface ChartDecision {
  readonly id: string;
  readonly action: 'add' | 'remove';
  readonly status: 'awaiting-viewer' | 'applied' | 'declined' | 'expired' | 'unknown';
}

/** Stable, host-only controls. A retained control cannot act on a replacement proposal. */
export interface ChartApproval {
  readonly result: PendingChart['result'];
  approve(): Promise<void>;
  decline(): Promise<void>;
}

const button = { background: wash, color: ink, border: line, borderRadius: 6, padding: '6px 12px', font: 'inherit' };

/** The same accessible control as the hook's default, for mounting beside chat. */
export function DashboardChartApproval({ pending }: { pending: ChartApproval }) {
  const adding = pending.result.action === 'add';
  return (
    <div role="group" aria-label="Proposed chart change"
      style={{ color: ink, background: paper, border: line, borderRadius: 8, padding: 12, overflowWrap: 'anywhere' }}>
      <strong>{pending.result.title}</strong>
      <p>{pending.result.why}</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" style={button} onClick={() => void pending.approve()}>{adding ? 'Add chart' : 'Remove chart'}</button>
        <button type="button" style={button} onClick={() => void pending.decline()}>{adding ? 'Dismiss' : 'Keep chart'}</button>
      </div>
    </div>
  );
}
