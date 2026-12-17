import type { LedgerView, GapView, ReadinessView } from '../model/analysis.js';
import { own } from '../linkedView.js';
import { guardReasonOf } from '../notJudged.js';

export function mapReadiness(analyses: readonly unknown[] | undefined): ReadinessView[] {
  return (analyses ?? []).map((a) => {
    const o = a as ReadinessView & { missingColumns?: readonly string[] };
    const guard = own(a, 'guardNotJudged');
    return {
      id: o.id,
      kind: o.kind,
      produces: o.produces,
      ready: o.ready,
      blockedBy: o.blockedBy,
      missingColumns: o.missingColumns,
      selectedRows: o.selectedRows,
      minPoints: o.minPoints,
      // a reason this build does not know still says the guard was not judged: never a bare `blocked:`
      ...(guard === undefined ? {} : { guardNotJudged: guardReasonOf(guard) }),
    };
  });
}

export function mapLedgerBase(fdr: unknown): Omit<LedgerView, 'cursorTests' | 'honesty'> {
  const f = (fdr ?? {}) as { procedure?: string; alpha?: number; tests?: number; discoveries?: number; wealth?: number; ledger?: readonly { step: number; hypothesisId: string; pValue: number; alphaThreshold: number; reject: boolean; wealthAfter: number }[] };
  return {
    procedure: f.procedure ?? 'LORD++',
    alpha: f.alpha ?? 0.05,
    tests: f.tests ?? 0,
    discoveries: f.discoveries ?? 0,
    wealth: f.wealth ?? 0,
    steps: (f.ledger ?? []).map((s) => ({ step: s.step, hypothesisId: s.hypothesisId, pValue: s.pValue, alphaThreshold: s.alphaThreshold, reject: s.reject, wealthAfter: s.wealthAfter })),
  };
}

export function mapGaps(gaps: readonly unknown[] | undefined): GapView[] {
  return (gaps ?? []).map((g) => {
    const o = g as GapView;
    return { code: o.code, op: o.op, detail: o.detail, target: o.target };
  });
}
