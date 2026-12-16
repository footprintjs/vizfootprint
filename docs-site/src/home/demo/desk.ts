/**
 * Everything the live section needs from the library, wired once per visitor: a session that
 * keeps the steps, an agent port whose acts are shown on the charts, and a port that lets the
 * guide read what is on the screen. No model is connected. The guide in `guide.ts` makes the
 * tool calls a model would make.
 */
import { buildDashboard, vizAsTools } from 'vizfootprint';
import { branchPathOf } from 'vizfootprint/session';
import { createDashboardHover, createSessionView, createViewLocators, sessionSource } from 'vizfootprint-ui';
import { createPointer, createVizScreenTools, onScreen, type OnScreenAnswer, type ViewLookup } from 'vizfootprint-ui/pointer';
import { ROWS, type SplitBy } from './bars.ts';
import { FLOWN, QUESTION, SHARE, TITLES, type ChartId } from './names.ts';

export interface Asked {
  readonly words: string;
  answer(yes: boolean): void;
}

export interface DeskOptions {
  /** Words for a screen reader while the arrow works. */
  readonly announce: (words: string) => void;
  /** Shows a Yes and a No. Called with nothing once the question is over. */
  readonly onAsk: (asked: Asked | undefined) => void;
}

export interface Mark {
  readonly chart: string;
  readonly mark: string;
  readonly label: string;
  readonly measure: number;
}

interface Landed {
  readonly ok: boolean;
  readonly commit?: { readonly id: string };
}

/** Two frames: one for React to draw the new state, one for the browser to lay it out. */
const drawn = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));

export function openDesk({ announce, onAsk }: DeskOptions) {
  const session = buildDashboard({
    meta: { title: QUESTION },
    data: { flights: { rows: ROWS.map((row) => ({ ...row })), key: 'id' } },
    defaultTable: 'flights',
    actors: {
      [SHARE]: { actor: 'user', label: TITLES[SHARE] },
      [FLOWN]: { actor: 'user', label: TITLES[FLOWN] },
    },
    encodings: [
      { viewId: SHARE, chartKind: 'bar', channels: ['x'], initial: { x: 'airline' } },
      { viewId: FLOWN, chartKind: 'bar', channels: ['x'], initial: { x: 'airport' } },
    ],
  }).createSession();

  const view = createSessionView(sessionSource(session), { as: 'user' });
  const hover = createDashboardHover();
  const locators = createViewLocators([SHARE, FLOWN]);
  const splitBy = () => (view.getState().encodings?.[SHARE]?.x ?? 'airline') as SplitBy;

  // What the guide may read: the bars as drawn, and only while the picture matches the step in view.
  let pictured: string | null = null;
  const screen = createVizScreenTools({
    charts: [
      { viewId: SHARE, field: 'airline', title: TITLES[SHARE], unit: 'of every 100 flights' },
      { viewId: FLOWN, field: 'airport', title: TITLES[FLOWN], unit: 'flights' },
    ],
    revision: () => pictured,
    glide: true,
    showCursor: true,
  });

  // What the guide may do. `onScreen` takes each call to its bar first, and the act lands at the press.
  const views: ViewLookup = (viewId) => {
    const locate = locators.get(viewId);
    if (!locate) return undefined;
    const x = viewId === SHARE ? splitBy() : 'airport';
    return { locate, element: `[data-chart="${viewId}"]`, shows: { x }, bands: ['x'], fieldControls: ['x'] };
  };
  const pointer = createPointer({ announce });
  const tools = vizAsTools(session, { as: 'agent', notes: true, selectionActors: true });
  const shown = { pointer, views, hover: hover.set };
  const free = onScreen(tools, shown);
  const asking = onScreen(tools, {
    ...shown,
    ask: ({ words, signal }) =>
      new Promise<OnScreenAnswer>((resolve) => {
        const end = (answer?: OnScreenAnswer) => {
          onAsk(undefined);
          if (answer) resolve(answer);
        };
        signal.addEventListener('abort', () => end(), { once: true });
        onAsk({ words, answer: (yes) => end(yes ? { approval: { by: 'user' } } : { decline: { by: 'user' } }) });
      }),
  });

  const desk = {
    session,
    view,
    hover,
    locators,
    screen,
    splitBy,
    /** The step on this path that split the share chart the way it is split now. */
    lastSplit() {
      const { commits, cursor } = view.getState();
      return branchPathOf(commits, cursor).findLast(({ viewId }) => viewId === `encoding:${SHARE}`)?.id;
    },
    /** Ask for a yes before anything on a chart changes. */
    askFirst: false,
    /** The chart publishes which step it has drawn. A read of any other step is refused. */
    picture(cursor: string | null) {
      pictured = `at ${cursor ?? 'the start'}`;
    },
    /** One change to a chart, shown on the chart, then the page brought up to date. Answers with the step it landed. */
    async act(args: Record<string, unknown>): Promise<string | undefined> {
      const result = (await (desk.askFirst ? asking : free).call('viz.dispatch', args)) as unknown as Landed;
      await view.refresh();
      await drawn();
      return result.ok ? result.commit?.id : undefined;
    },
    /** A finding is kept as a bookmark on its step and a note whose words link back to it. Neither has a place on a chart. */
    async keep(label: string, text: string): Promise<void> {
      await tools.call('viz.bookmark', { label });
      await tools.call('viz.note', { text, intent: 'write the finding down' });
      await view.refresh();
    },
    /** The numbers on the screen now, as the guide's own tool reads them. */
    async read(chart: ChartId): Promise<{ snapshot: string; marks: readonly Mark[] } | undefined> {
      const answer = (await screen.call('chart_context', {})) as {
        ok: boolean;
        snapshot: string;
        charts: readonly { chart: string; title: string }[];
        marks: readonly Mark[];
      };
      if (!answer.ok) return undefined;
      const id = answer.charts.find((entry) => entry.title === TITLES[chart])?.chart;
      return { snapshot: answer.snapshot, marks: answer.marks.filter((mark) => mark.chart === id) };
    },
    /** Moves the arrow over some bars. It changes nothing and adds no step. */
    async pointAt(snapshot: string, marks: readonly Mark[]): Promise<boolean> {
      for (const { mark } of marks) {
        const cue = (await screen.call('point_at_mark', { snapshot, mark })) as { ok: boolean; display?: string };
        if (!cue.ok || cue.display !== 'shown') return false;
      }
      return marks.length > 0;
    },
    /** Lifts the arrow and its label off the charts, once an answer has been read. */
    rest() {
      pointer.clear();
      screen.reset();
    },
    close() {
      pointer.dispose();
      screen.dispose();
      view.dispose();
    },
  };
  return desk;
}

export type Desk = ReturnType<typeof openDesk>;
