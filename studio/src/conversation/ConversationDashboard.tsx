import { useId, useState } from 'react';
import {
  dismissPanel, movePanel, inspectPanel, restoreConversationDashboard,
  type ConversationPanel, type ConversationState, type ConversationView, type ResolveConversationResult,
} from 'vizfootprint/conversation';
import type { ChartEmission } from 'vizfootprint/selection';
import type { RenderSelection } from 'vizfootprint/ui';
import type { MarkScreen } from 'vizfootprint/ui/binding';
import { ConversationFigure } from './ConversationFigure.js';
import { ConversationPlot } from './ConversationPlot.js';

export interface ConversationDashboardProps {
  /** Trusted active chat from the host, independent of the saved document. */
  readonly conversation: string;
  /** Null or undefined while there is no dashboard yet. */
  readonly state: ConversationState | null | undefined;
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
  readonly state: ConversationState;
  readonly refresh: object;
  readonly panel: ConversationPanel;
  readonly index: number;
}

function Panel({ state, refresh, resolve, panel, index, onSelect, selectionFor, markScreenFor, onChange, onSave }: PanelProps) {
  const title = useId();
  // A denied gesture invalidates this paint. Only a new host render can
  // check for a restored grant. Do not reread on the denial render.
  const [retired, retire] = useState<object>();
  const current = () => inspectPanel(state, panel, resolve);
  const read = retired === refresh ? { status: 'unavailable' as const } : current();
  const view = 'view' in read ? read.view : undefined;
  const historical = read.status === 'historical';
  function act(callback: (fresh: ConversationView) => void) {
    // Only a live chart has these actions, so a readable view here is the current one.
    const fresh = current();
    if ('view' in fresh) callback(fresh.view);
    else retire(refresh);
  }
  const select = onSelect && ((emission: ChartEmission) => act(fresh => onSelect(fresh, emission)));
  const save = !historical && onSave && (() => act(fresh => onSave(fresh, panel)));
  return (
    <article aria-labelledby={title} style={{
      minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12, overflowWrap: 'anywhere',
      background: 'var(--vzf-surface)', border: '1px solid var(--vzf-line)', borderRadius: 14,
      padding: 'clamp(12px, 2vw, 18px)', lineHeight: 1.45,
    }}>
      {view ? <>
        <header>
          {historical && <p role="status">Historical result · Revision {panel.revision}</p>}
          <div style={{ color: 'var(--vzf-ink-soft)', fontSize: 13 }}>
            <bdi>{view.subject}</bdi> · <bdi>{view.statistic}</bdi> ({view.unit})
          </div>
          <h3 id={title} style={{ margin: '3px 0', fontSize: '1.15em', lineHeight: 1.3 }}>{view.title}</h3>
          <div style={{ color: 'var(--vzf-ink-soft)', fontSize: 13 }}>
            <bdi>{view.scope}</bdi> · <bdi>{view.window}</bdi>
          </div>
        </header>
        {historical ? (
          <ConversationFigure view={view} />
        ) : <ConversationPlot view={view} selection={selectionFor?.(view)}
          onEmit={select} markScreenFor={markScreenFor} />}
      </> : <p role="status" id={title}>
        {read.status === 'newer-unavailable' ? 'Latest result unavailable' :
          read.status === 'changed' ? 'Result changed. Refresh the chart.' :
            read.status === 'expired' ? 'Result expired' : 'Result unavailable'}
      </p>}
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

const NO_CHARTS = 'No charts in this conversation.';

/** Use a separate state and host session per conversation and viewer. */
export function ConversationDashboard(props: ConversationDashboardProps) {
  // Nothing saved yet is not a failure. A saved document that cannot be read is.
  if (props.state == null) return <p role="status">{NO_CHARTS}</p>;
  const state = restoreConversationDashboard(props.conversation, props.state);
  if (!state) return <p role="status">Result unavailable</p>;
  const { panels } = state;
  const refresh = {};
  const missing = state.latest.filter(head => head.id === null && !panels.some(p => p.resultId === head.resultId));
  return (
    <section key={props.conversation} className="vzf" aria-label="Conversation dashboard"
      style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 23rem), 1fr))' }}>
      {missing.length > 0 && <p role="status">
        {missing.length === 1 ? 'Latest result unavailable' : `${missing.length} latest results unavailable`}
      </p>}
      {panels.length === 0 && !missing.length && <p role="status">{NO_CHARTS}</p>}
      {panels.map((panel, index) => <Panel key={panel.snapshot} {...props} refresh={refresh} state={state} panel={panel} index={index} />)}
    </section>
  );
}
