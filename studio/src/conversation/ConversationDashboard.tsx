import { useId } from 'react';
import {
  dismissPanel, movePanel, readPanel, restoreConversationDashboard,
  type ConversationPanel, type ConversationState, type ConversationView, type ResolveConversationResult,
} from 'vizfootprint/conversation';
import type { ChartEmission } from 'vizfootprint/selection';
import type { RenderSelection } from 'vizfootprint/ui';
import type { MarkScreen } from 'vizfootprint/ui/binding';
import { ConversationPlot } from './ConversationPlot.js';

export interface ConversationDashboardProps {
  readonly state: ConversationState;
  /** Check access and return the exact requested revision. Rerender on access changes. */
  readonly resolve: ResolveConversationResult;
  /** Omit to hide the dismissal and ordering controls. */
  readonly onChange?: (next: ConversationState) => void;
  /** The host owns the session. Each gesture yields one data-space emission. */
  readonly onSelect?: (view: ConversationView, selection: ChartEmission) => void;
  /** Supply only the session clauses authorized and compatible with this panel. */
  readonly selectionFor?: (view: ConversationView) => RenderSelection | undefined;
  /** Optional grant for reading drawn marks in a native SVG chart. */
  readonly markScreenFor?: (view: ConversationView) => MarkScreen | undefined;
  /** Persist the pin in the host. The authorized view is temporary. */
  readonly onSave?: (view: ConversationView, pin: ConversationPanel) => void;
}

interface PanelProps extends ConversationDashboardProps {
  readonly panel: ConversationPanel;
  readonly index: number;
}

function Panel({ state, resolve, panel, index, onSelect, selectionFor, markScreenFor, onChange, onSave }: PanelProps) {
  const title = useId();
  const current = () => readPanel(panel, resolve);
  const view = current();
  // A grant can expire between the last paint and a press. Check the exact
  // pin again for either action instead of handing out the rendered copy.
  const select = onSelect && ((emission: ChartEmission) => {
    const fresh = current();
    if (fresh) onSelect(fresh, emission);
  });
  const save = onSave && (() => {
    const fresh = current();
    if (fresh) onSave(fresh, panel);
  });
  return (
    <article aria-labelledby={title} style={{
      minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12, overflowWrap: 'anywhere',
      background: 'var(--vzf-surface)', border: '1px solid var(--vzf-line)', borderRadius: 14,
      padding: 'clamp(12px, 2vw, 18px)', lineHeight: 1.45,
    }}>
      {view ? <>
        <header>
          <div style={{ color: 'var(--vzf-ink-soft)', fontSize: 13 }}>
            <bdi>{view.subject}</bdi> · <bdi>{view.statistic}</bdi> ({view.unit})
          </div>
          <h3 id={title} style={{ margin: '3px 0', fontSize: '1.15em', lineHeight: 1.3 }}>{view.title}</h3>
          <div style={{ color: 'var(--vzf-ink-soft)', fontSize: 13 }}>
            <bdi>{view.scope}</bdi> · <bdi>{view.window}</bdi>
          </div>
        </header>
        <ConversationPlot key={panel.snapshot} view={view} selection={selectionFor?.(view)}
          onEmit={select} markScreenFor={markScreenFor} />
      </> : <p role="status" id={title}>Result unavailable</p>}
      {(onChange || (view && save)) && (
        <div role="group" aria-labelledby={title} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 'auto' }}>
          {view && save && <button className="vzf-btn" type="button" onClick={save}>Save finding</button>}
          {onChange && <>
            <button className="vzf-btn vzf-btn-ghost" type="button" disabled={index === 0}
              onClick={() => onChange(movePanel(state, panel.id, index - 1))}>Move earlier</button>
            <button className="vzf-btn vzf-btn-ghost" type="button" disabled={index === state.panels.length - 1}
              onClick={() => onChange(movePanel(state, panel.id, index + 1))}>Move later</button>
            <button className="vzf-btn vzf-btn-ghost" type="button"
              onClick={() => onChange(dismissPanel(state, panel.id))}>Dismiss</button>
          </>}
        </div>
      )}
    </article>
  );
}

/** Use a separate state and host session per conversation and viewer. */
export function ConversationDashboard(props: ConversationDashboardProps) {
  const owner = Object.getOwnPropertyDescriptor(props.state, 'conversation')?.value;
  const state = restoreConversationDashboard(owner, props.state);
  if (!state) return <p role="status">Result unavailable</p>;
  const { panels } = state;
  return (
    <section className="vzf" aria-label="Conversation dashboard"
      style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 23rem), 1fr))' }}>
      {panels.length === 0 && <p role="status">No charts in this conversation.</p>}
      {panels.map((panel, index) => <Panel key={panel.id} {...props} state={state} panel={panel} index={index} />)}
    </section>
  );
}
