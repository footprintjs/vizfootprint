/** One example on its own session, over the context the library collects while you use it. */
import { Component, useEffect, useState, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';
import { vizAsTools } from 'vizfootprint';
import { DashboardContextProvider, createDashboardContext, useSessionView } from 'vizfootprint/ui';
import 'vizfootprint/ui/styles.css';
import { openCafe, type ExampleProps } from './cafe.ts';
import { ContextOf } from './contextOf.ts';
import { Reads } from './Reads.tsx';
import { told } from './reads.ts';

const files = import.meta.glob<{ default: ComponentType<ExampleProps> }>('./examples/*.tsx');

const PICKS = ['Mocha', 'Tea', 'Cocoa'];

class Caught extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    return this.state.failed ? <p>This example could not be drawn.</p> : this.props.children;
  }
}

/** `reads`: the strip of what the agent reads. Off where the part itself is the point. */
export default function Exhibit({ id, agent = false, reads = true }: { id: string; agent?: boolean; reads?: boolean }) {
  const [{ session, view }] = useState(openCafe);
  const [context] = useState(createDashboardContext);
  const [pick, next] = useState(0);
  const state = useSessionView(view);
  useSyncExternalStore(context.subscribe, context.read, context.read);
  const [Example, draw] = useState<ComponentType<ExampleProps> | null>(null);
  useEffect(() => void files[`./examples/${id}.tsx`]!().then((file) => draw(() => file.default)), [id]);
  const drink = PICKS[pick % PICKS.length]!;

  const letAgent = async () => {
    next(pick + 1);
    await vizAsTools(session, { as: 'agent' }).call('viz.dispatch', { verb: 'select', viewId: 'drinks', field: 'drink', value: drink, intent: `look at ${drink} alone` });
    await view.refresh();
  };

  return (
    <div className="exhibit">
      <div className="exhibit-stage vzf" data-theme="light">
        <ContextOf.Provider value={context}>
          <DashboardContextProvider context={context}>
            <Caught>
              {Example ? <Example view={view} session={session} /> : <p className="exhibit-wait">Loading. The examples need JavaScript.</p>}
            </Caught>
          </DashboardContextProvider>
        </ContextOf.Provider>
      </div>
      {agent && (
        <p className="exhibit-agent">
          <button type="button" onClick={() => void letAgent()}>Let an agent pick {drink}</button>
          {state.commits.length > 0 && <button type="button" className="quiet" onClick={() => void view.clearAll()}>Clear</button>}
        </p>
      )}
      {reads && <Reads told={told(context, state)} data={() => ({ charts: context.read().charts, selections: state.selections })} />}
    </div>
  );
}
