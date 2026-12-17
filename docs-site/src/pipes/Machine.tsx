/** The board at work. A real session, a real chart, its real context, and an agent that reads only what it is given. */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { buildDashboard, vizAsTools } from 'vizfootprint';
import { DashboardContextProvider, VizBar, createDashboardContext, createSessionView, createViewLocators, sessionSource, useSessionView, useViewInteractions } from 'vizfootprint/ui';
import { createPointer, createVizDashboardAssistant, onScreen } from 'vizfootprint/ui/pointer';
import { applyMeasurementUpdate } from 'vizfootprint/ui/screen';
import 'vizfootprint/ui/styles.css';
import { Tubes, type Parcel, type PipeId } from './Tubes.tsx';
import { WAITS, byShop } from './cafe.ts';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pause = (ms: number) => new Promise((go) => setTimeout(go, ms));
const [ID, SHOPS] = ['waits', 'shops'] as const;
const ALL = byShop();

function open() {
  const session = buildDashboard({
    data: { orders: { rows: WAITS.map(({ category, count }, id) => ({ id, drink: category, wait: count })), key: 'id' } },
    defaultTable: 'orders',
    actors: { [ID]: { actor: 'user', label: 'Wait by drink' }, [SHOPS]: { actor: 'user', label: 'Orders by shop' } },
  }).createSession();
  const dashboard = createDashboardContext({ includeHover: false, metadata: { [ID]: { title: 'Wait by drink', channels: { y: { field: 'wait', label: 'Wait', unit: 'min' } } }, [SHOPS]: { title: 'Orders by shop' } } });
  const now = { revision: '' };
  const assistant = createVizDashboardAssistant(dashboard, {
    // what the agent may read: the bars of the first chart, and of the second what it shows but not its bars
    charts: [{ viewId: ID, field: 'drink', title: 'Wait by drink', unit: 'min' }],
    describeOnly: [SHOPS],
    revision: () => now.revision,
    scope: () => 'this visit',
    investigation: 'compare',
  });
  const locators = createViewLocators([ID]);
  // stops an act on its way when the rows change under it: the pointer does not land on an old chart
  const halt = { stop: new AbortController() };
  const tools = onScreen(vizAsTools(session, { as: 'agent' }), {
    pointer: createPointer(),
    signal: () => halt.stop.signal,
    views: (viewId) => {
      const locate = locators.get(viewId);
      return locate && { locate, element: '#pipes-chart', shows: { x: 'drink' }, bands: ['x'] };
    },
  });
  return { session, view: createSessionView(sessionSource(session), { as: 'user' }), dashboard, now, assistant, locators, tools, halt };
}
type Turn = Awaited<ReturnType<ReturnType<typeof open>['assistant']['prepareWithMeasurements']>>;
type Known = NonNullable<ReturnType<typeof applyMeasurementUpdate>>;
interface Reading { readonly label: string; readonly measure: number; readonly picked: boolean }
interface Answer { readonly n: number; readonly all: boolean; readonly readings: readonly Reading[] }

/** A board that stays in its frame: the rows and the picks, which share their pipes. */
function Part({ id, name, children }: { id: string; name: string; children: ReactNode }) {
  return (
    <section data-part={id} className="pl-module pl-part" aria-label={name}>
      <header><h3>{name}</h3></header>
      <div className="pl-inside">{children}</div>
    </section>
  );
}

function Module({ id, name, says, children }: { id: string; name: string; says?: ReactNode; children: ReactNode }) {
  const [[x, y], move] = useState<readonly [number, number]>([0, 0]);
  const held = useRef<readonly [number, number] | null>(null);
  // like any board of modules: take one by its title and put it where you like. The pipes come along.
  const grab = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse') return;
    held.current = [event.clientX - x, event.clientY - y];
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const drag = (event: PointerEvent<HTMLElement>) => {
    if (!held.current) return;
    move([event.clientX - held.current[0], event.clientY - held.current[1]]);
    event.currentTarget.dispatchEvent(new CustomEvent('module-moved', { bubbles: true }));
  };
  return (
    <section data-module={id} className="pl-module" aria-label={name} style={{ '--x': `${x}px`, '--y': `${y}px` } as CSSProperties}>
      <header onPointerDown={grab} onPointerMove={drag} onPointerUp={() => (held.current = null)}><h3>{name}</h3>{says}</header>
      <div className="pl-inside">{children}</div>
    </section>
  );
}

export function Machine() {
  const [{ session, view, dashboard, now, assistant, locators, tools, halt }] = useState(open);
  const board = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState(WAITS);
  const [drawn, setDrawn] = useState({ rows: WAITS, version: 1 });
  const [parcels, setParcels] = useState<readonly Parcel[]>([]);
  const [answers, setAnswers] = useState<readonly Answer[]>([]);
  const [moved, setMoved] = useState(0);
  const [busy, setBusy] = useState(false);
  const [unread, setUnread] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const turn = useRef<Turn | null>(null);
  const known = useRef<Known | undefined>(undefined);
  const count = useRef(0);

  // on a phone the chart is drawn for the room it has, so its words stay readable
  const [small, setSmall] = useState(false);
  useEffect(() => {
    const narrow = matchMedia('(max-width: 899px)');
    const look = () => setSmall(narrow.matches);
    look();
    narrow.addEventListener('change', look);
    return () => narrow.removeEventListener('change', look);
  }, []);

  const state = useSessionView(view);
  const chart = useViewInteractions(view, ID);
  now.revision = `${state.cursor}-${drawn.version}`;
  const context = useSyncExternalStore(dashboard.subscribe, dashboard.read, dashboard.read);

  const send = async (pipe: PipeId, says: string, { back = false, slow = false } = {}) => {
    if (still()) return;
    const key = ++count.current;
    setParcels((all) => [...all, { key, pipe, says, back, slow }]);
    await pause(slow ? 1560 : 760);
  };
  const gone = (key: number) => setParcels((all) => all.filter((one) => one.key !== key));

  // A change of the rows goes both ways at once. The straight one is the longer way, so both arrive together: the context
  // is not called fresh before the new rows are drawn.
  // Only the version goes the straight way; the values reach the context through the dashboard, once drawn.
  const sent = useRef(WAITS);
  const versions = useRef(1);
  // Changes of the rows not drawn yet. The agent waits for them before it reads or acts.
  const moving = useRef(0);
  useEffect(() => {
    if (rows === sent.current) return;
    moving.current += 1;
    halt.stop.abort();
    let fired = false;
    const wait = setTimeout(() => {
      fired = true;
      const what = rows.find(({ count }, i) => count !== sent.current[i]!.count);
      sent.current = rows;
      const version = (versions.current += 1);
      void send('direct', `version ${version}`, { slow: true });
      void send('data', what ? `${what.category} ${what.count.toFixed(1)}` : 'rows').then(() => {
        setDrawn({ rows, version });
        moving.current -= 1;
      });
    }, 160); // while a slider moves, only where it rests
    return () => {
      clearTimeout(wait);
      if (!fired) moving.current -= 1;
    };
  }, [rows]);
  /** Resolves once no change of the rows is on its way and the screen has drawn the last one. */
  const rested = async () => {
    while (moving.current > 0) await new Promise((done) => setTimeout(done, 60));
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  };

  // What was drawn comes from the screen, after the chart is on the page. The version and the step come from the source.
  const step = state.commits.find(({ id }) => id === state.cursor);
  const clause = state.selections.find(({ viewId }) => viewId === ID);
  const picked = clause?.value == null ? undefined : String(clause.value);
  const pick = useMemo(() => [
    ['picked', picked ?? 'nothing'],
    ['by', step ? (step.actor === 'agent' ? 'the agent' : 'a person') : 'nobody yet'],
    ['why', step?.intent || 'none given'],
  ] as const, [state]);
  const lines = useMemo(() => {
    const bar = context.charts.find(({ viewId }) => viewId === ID);
    const bars = context.charts.reduce((sum, { marks }) => sum + (marks ?? 0), 0);
    const range = bar?.channels.y?.domain?.map((at) => Number(at).toFixed(1).replace('.0', '')).join(' to ');
    return [
      ['data', context.dataVersion === undefined ? 'none' : `version ${context.dataVersion}`],
      // the host hands over the version and the step; who took it and why stay with the step, for a tool to read
      ['step', state.cursor ?? 'none yet'],
      ['charts', bar ? `${context.charts.length}, with ${bars} bars` : 'none'],
      ['wait', range ? `${range} ${bar!.channels.y!.unit}` : 'none'],
      // what is picked reaches the context as the chart draws it
      ['picked', bar?.outline?.values.join(', ') || 'nothing'],
    ] as const;
  }, [context, state]);
  const key = JSON.stringify(lines);
  const [ledger, setLedger] = useState<{ readonly key: string; readonly lines: typeof lines; readonly was: Readonly<Record<string, string>> }>({ key: '', lines, was: {} });
  const [picks, setPicks] = useState(pick);
  const old = ledger.key !== key;
  useEffect(() => {
    if (!context.charts.length) return;
    let stopped = false;
    const before = ledger.key ? ledger.lines : [];
    const was = Object.fromEntries(before.flatMap(([name, says], i) => (says === lines[i]![1] ? [] : [[name, says]])));
    if (ledger.key && !Object.keys(was).length) return;
    const run = async () => {
      const stepped = 'step' in was;
      if (stepped) await send('data', pick[0][1], { back: true }); // a press is kept at the source first
      if (stopped) return;
      setPicks(pick);
      const ways = [send('context', before.length && !('wait' in was) ? 'drawn again' : 'what it drew')];
      if (stepped || !before.length) ways.push(send('direct', stepped ? `step ${state.cursor}` : 'version 1'));
      await Promise.all(ways);
      if (!stopped) setLedger({ key, lines, was });
    };
    void run();
    return () => { stopped = true; };
  }, [key]);

  const settled = async () => {
    // a chart is read after it is drawn
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
  };
  const ask = async () => {
    setBusy(true);
    try {
      await asked();
    } finally {
      setBusy(false);
    }
  };
  const asked = async () => {
    await send('ask', turn.current ? 'what changed?' : 'what is here?', { back: true });
    await settled();
    const next = await assistant.prepareWithMeasurements(Boolean(known.current));
    const { measurements } = next;
    known.current = applyMeasurementUpdate(known.current, measurements) ?? undefined;
    setUnread(!measurements.ok);
    if (measurements.ok) {
      const given = measurements.kind === 'full' ? measurements.marks : measurements.changes;
      await send('ask', measurements.kind === 'full' ? `all ${given.length} readings` : `${given.length} changed`);
      next.acknowledge();
      turn.current = next;
      const readings = given.map(({ label, measure, outline }) => ({ label: String(label), measure: Number(measure), picked: outline === 'selected' }));
      setAnswers((all) => [...all, { n: all.length + 1, all: measurements.kind === 'full', readings }]);
    }
  };
  // It never acts on an old answer: it waits for rows on their way, asks first if the answer is old, looks again just
  // before it acts, and a change of the rows while the pointer moves stops the act.
  const act = async () => {
    setGaveUp(false);
    setBusy(true);
    try {
      for (let tries = 0; tries < 3; tries++) {
        await rested();
        if (!turn.current?.current()) await asked();
        const longest = [...(known.current?.marks ?? [])].sort((a, b) => Number(b.measure) - Number(a.measure))[0];
        if (!longest) return;
        await send('act', `pick ${longest.label}`);
        if (moving.current > 0 || !turn.current?.current()) continue; // something changed on the way: ask again
        halt.stop = new AbortController();
        await tools.call('viz.dispatch', { verb: 'select', viewId: ID, field: 'drink', value: String(longest.label), intent: 'it waits longest' });
        if (halt.stop.signal.aborted) continue; // the rows changed while the pointer moved: nothing landed, ask again
        await view.refresh();
        return;
      }
      setGaveUp(true); // the screen kept changing: it says so, and does not pick
    } finally {
      setBusy(false);
    }
  };

  const fresh = Boolean(turn.current?.current());
  const last = answers.at(-1);
  return (
    <div className="pl-board" ref={board}>
      <BoardMoves board={board} moved={() => setMoved((n) => n + 1)} />
      <Tubes moved={moved} parcels={parcels} gone={gone} />
      <div data-module="source" className="pl-source">
      <Part id="data" name="Data">
        <ul className="pl-rows">
          {rows.map(({ category, count }, i) => (
            <li key={category} className={count !== WAITS[i]!.count ? 'new' : ''}>
              <label><span>{category}</span>
                <input type="range" min={1} max={15} step={0.1} value={count} onChange={({ target }) => setRows((all) => all.map((row, at) => (at === i ? { ...row, count: Number(target.value) } : row)))} /></label>
              <output>{count.toFixed(1)}</output>
            </li>
          ))}
        </ul>
      </Part>
      <Part id="picks" name="Picks">
        <dl className="pl-ledger">
          {picks.map(([name, says]) => <div key={name}><dt>{name}</dt><dd>{says}</dd></div>)}
        </dl>
      </Part>
      </div>
      <Module id="screen" name="Dashboard">
        <DashboardContextProvider context={dashboard} cursor={state.cursor} dataVersion={drawn.version}>
          <div className="pl-dash vzf" data-theme="light" data-linked={picked ? '' : undefined}>
            <h4>Wait, in minutes</h4>
            <div id="pipes-chart">
            <VizBar viewId={ID} field="drink" label="Drink" width={small ? 210 : 330} height={small ? 170 : 250} ariaLabel="Wait by drink, in minutes" data={drawn.rows} selection={chart.selection} onEmit={chart.onEmit} locate={locators.get(ID)} screen={assistant.bar(ID)} />
            </div>
            <h4>Orders by shop{picked && <em>{picked}</em>}</h4>
            <div>
              <VizBar viewId={SHOPS} field="shop" label="Shop" width={small ? 210 : 330} height={small ? 170 : 250} ariaLabel={picked ? `Orders by shop, with ${picked} lit` : 'Orders by shop'} data={ALL} {...(picked && { highlight: byShop(picked) })} colorOf={() => (picked ? '#ffc700' : '#b9a8fb')} />
            </div>
          </div>
        </DashboardContextProvider>
      </Module>
      <Module id="context" name="Context ledger" says={<i className={old ? 'old' : 'fresh'}>{old ? 'old' : 'fresh'}</i>}>
        <dl className={old ? 'pl-ledger is-old' : 'pl-ledger'} key={ledger.key}>
          {ledger.lines.map(([name, says]) => (
            <div key={name} className={ledger.was[name] !== undefined ? 'changed' : ''}>
              <dt>{name}</dt>
              <dd>{ledger.was[name] !== undefined && <><del>{ledger.was[name]}</del> </>}{says}</dd>
            </div>
          ))}
        </dl>
      </Module>
      <Module id="agent" name="Agent" says={last && <i className={fresh ? 'fresh' : 'old'}>{fresh ? 'its answer is fresh' : 'its answer is out of date'}</i>}>
        <div className="pl-turns">
          {answers.slice(-2).map(({ n, all, readings }) => (
            <div key={n} className="pl-turn">
              <b>Turn {n}</b><span>{all ? 'all of it' : 'only what changed'}</span>
              <ul>{readings.map(({ label, measure, picked }) => <li key={label}>{label} <strong>{measure.toFixed(1)}</strong>{picked && <em> picked</em>}</li>)}{!readings.length && <li>nothing new</li>}</ul>
            </div>
          ))}
          {gaveUp && <p>The screen kept changing, so it did not pick. Try again once it rests.</p>}
          {unread ? <p>It could not read the chart yet. Ask again once it is drawn.</p> : !last && <p>It has not asked yet.</p>}
        </div>
        <p className="pl-doors">
          <button type="button" disabled={busy} onClick={() => void ask()}>{last ? 'What changed?' : 'What is here?'}</button>
          <button type="button" disabled={busy} onClick={() => void act()}>Pick the longest wait</button>
        </p>
      </Module>
    </div>
  );
}

/** Hears a module being moved, so that the pipes follow. */
function BoardMoves({ board, moved }: { board: { readonly current: HTMLElement | null }; moved: () => void }) {
  useEffect(() => {
    const el = board.current!;
    el.addEventListener('module-moved', moved);
    return () => el.removeEventListener('module-moved', moved);
  }, []);
  return null;
}
