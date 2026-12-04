/**
 * `<ReadinessPanel>` — each declared analysis and whether it can run at the
 * current cursor (D12 guards framing): READY, or BLOCKED with the taxonomy code
 * and any missing columns. When `onAnalyze` is supplied a READY row becomes a
 * button that declares the analysis. Controlled by the adapter's `readiness`.
 */
import type { ReadinessView } from '../adapter/types.js';

/** Why a minimum could not be checked here, in the screen's words: the analysis is then neither ready nor blocked by its guard. */
const NOT_JUDGED: Readonly<Record<NonNullable<ReadinessView['guardNotJudged']>, string>> = {
  'data-replaced': 'the data was replaced since this point',
  'version-incomparable': 'a version was named with the 3.x check and cannot be compared',
  'version-unknown': 'this point does not record which data it saw',
  'count-refused': 'the rows could not be counted',
  unstated: 'the session gave a reason this screen does not know',
};
const notJudgedText = (a: ReadinessView): string => `not judged here: ${NOT_JUDGED[a.guardNotJudged!]}, so its minimum of ${String(a.minPoints)} rows cannot be checked`;

export interface ReadinessPanelProps {
  readonly analyses: readonly ReadinessView[];
  /** When present, a ready analysis becomes clickable to declare it. */
  readonly onAnalyze?: (analysisId: string) => void;
  /** Render the built-in heading (default true — pass false inside a titled VizPanel). */
  readonly heading?: boolean;
  readonly className?: string;
}

export function ReadinessPanel(props: ReadinessPanelProps): JSX.Element {
  const { analyses, onAnalyze } = props;
  return (
    <div className={props.className} data-vzf="readiness-panel">
      {(props.heading ?? true) && <div className="vzf-section-head">Declared analyses — readiness at the cursor</div>}
      {analyses.length === 0 ? (
        <div className="vzf-muted" style={{ fontSize: '0.85em' }}>
          no analyses declared
        </div>
      ) : (
        analyses.map((a) => {
          const blockedText = a.ready ? '' : a.guardNotJudged !== undefined ? notJudgedText(a) : `blocked: ${a.blockedBy ?? ''}${a.missingColumns?.length ? ` (${a.missingColumns.join(', ')})` : ''}`;
          return (
            <div className="vzf-analysis-row" key={a.id} data-analysis={a.id}>
              <span className="vzf-analysis-id">{a.id}</span>
              <span className="vzf-analysis-kind">
                {a.kind}/{a.produces}
              </span>
              {a.ready ? (
                onAnalyze ? (
                  <button className="vzf-btn vzf-btn-primary" style={{ marginLeft: 'auto' }} onClick={() => onAnalyze(a.id)}>
                    run
                  </button>
                ) : (
                  <span className="vzf-ready">ready</span>
                )
              ) : (
                <span className="vzf-blocked" title={blockedText}>
                  {blockedText}
                </span>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
