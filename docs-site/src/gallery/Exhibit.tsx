/** One example on its own session, over the context the library collects while you use it. */
import { Component, useEffect, useRef, useState, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';
import { vizAsTools } from 'vizfootprint';
import { DashboardContextProvider, createDashboardContext, useSessionView } from 'vizfootprint/ui';
import 'vizfootprint/ui/styles.css';
import { asksOf } from './asks.ts';
import { openCafe } from './cafe.ts';
import { ContextOf } from './contextOf.ts';
import { openKitchen } from './kitchen.ts';
import type { World } from './list.ts';
import { Reads } from './Reads.tsx';
import { told } from './reads.ts';

const WORLDS = { cafe: openCafe, kitchen: openKitchen } as const satisfies Record<World, unknown>;
type Opened = ReturnType<(typeof WORLDS)[World]>;
const files = import.meta.glob<{ default: ComponentType<Opened> }>('./examples/*.tsx');

class Caught extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    return this.state.failed ? <p>This example could not be drawn.</p> : this.props.children;
  }
}

/** A map can be larger than its frame. What an agent picked or asked about comes into view there, and the page stays where it is. */
function bringIntoView(stage: HTMLElement, name: unknown) {
  const frame = stage.querySelector('.vzf-net-scroll'), mark = frame?.querySelector(`[data-node="${CSS.escape(String(name))}"]`);
  if (!frame || !mark) return;
  const [around, at] = [frame.getBoundingClientRect(), mark.getBoundingClientRect()];
  if (at.left < around.left || at.right > around.right) frame.scrollLeft += (at.left + at.right - around.left - around.right) / 2;
}

/** `reads`: the strip of what the agent reads. Off where the part itself is the point. */
export default function Exhibit({ id, world = 'cafe', agent = false, reads = true }: { id: string; world?: World | undefined; agent?: boolean | undefined; reads?: boolean }) {
  const [{ session, view }] = useState<Opened>(WORLDS[world]);
  const [context] = useState(createDashboardContext);
  const [turn, next] = useState(0);
  const state = useSessionView(view);
  useSyncExternalStore(context.subscribe, context.read, context.read);
  const [Example, draw] = useState<ComponentType<Opened> | null>(null);
  useEffect(() => void files[`./examples/${id}.tsx`]!().then((file) => draw(() => file.default)), [id]);
  const asks = asksOf(id);
  const now = asks[turn % asks.length]!;
  const stage = useRef<HTMLDivElement>(null);

  const letAgent = async () => {
    next(turn + 1);
    await vizAsTools(session, { as: 'agent' }).call('viz.dispatch', { verb: 'select', ...now.act, intent: now.intent });
    await view.refresh();
    bringIntoView(stage.current!, now.act.value ?? now.act.seed);
  };

  return (
    <div className="exhibit">
      <div className="exhibit-stage vzf" data-theme="light" ref={stage}>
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
          {/* both buttons have their room from the start, for the longest of the questions, so a press does not move the page */}
          <button type="button" onClick={() => void letAgent()}>
            Let an agent <span className="one-of">{asks.map((one) => <span key={one.name} hidden={one !== now}>{one.name}</span>)}</span>
          </button>
          <button type="button" className="quiet" hidden={!state.commits.length} onClick={() => void view.clearAll()}>Clear</button>
        </p>
      )}
      {reads && <Reads told={told(context, state)} data={() => ({ charts: context.read().charts, selections: state.selections })} />}
    </div>
  );
}
