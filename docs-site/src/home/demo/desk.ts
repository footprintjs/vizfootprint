/**
 * Everything the live section needs from the library, wired once per visitor: a session that
 * keeps the steps, an agent port whose acts are shown on the charts, and a port that lets the
 * guide read what is on the screen. No model is connected. The guide in `guide.ts` makes the
 * tool calls a model would make.
 *
 * THE PERSON WINS. The guide answers inside a turn, and a turn knows the step it stands at. A
 * press, a step back or Stop ends it: the arrow lifts before it presses, and no sentence is
 * written about a picture the guide did not make.
 */
import { buildDashboard, vizAsTools } from 'vizfootprint';
import { branchPathOf } from 'vizfootprint/session';
import { bookmarkTarget, createDashboardHover, createSessionView, createViewLocators, sessionSource } from 'vizfootprint/ui';
import { createPointer, createVizScreenTools, onScreen, type OnScreenAnswer, type ViewLookup } from 'vizfootprint/ui/pointer';
import { ROWS, type SplitBy } from './bars.ts';
import { FLOWN, QUESTION, SHARE, TITLES, numbered, plain, type ChartId } from './names.ts';

export interface Asked {
  readonly words: string;
  answer(yes: boolean): void;
}

export interface DeskOptions {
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
  readonly commit?: { readonly id: string; readonly parent: string | null };
}

/** The turn is over before its answer is: the person took over, a step was refused, or a chart could not be read. */
export class Stopped extends Error {}

/** Two frames: one for React to draw the new state, one for the browser to lay it out. */
const drawn = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));

export function openDesk({ onAsk }: DeskOptions) {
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

  /** The answer being given: the step it stands at, and the way to stop it. */
  let turn: { at: string | null; readonly stop: AbortController } | undefined;
  const signal = () => turn?.stop.signal;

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
    signal,
  });

  // What the guide may do. `onScreen` takes each call to its bar first, and the act lands at the press.
  const views: ViewLookup = (viewId) => {
    const locate = locators.get(viewId);
    if (!locate) return undefined;
    const x = viewId === SHARE ? splitBy() : 'airport';
    return { locate, element: `[data-chart="${viewId}"]`, shows: { x }, bands: ['x'], fieldControls: ['x'] };
  };
  const pointer = createPointer();
  const rest = () => {
    pointer.clear();
    screen.reset();
  };

  const halt = () => {
    turn?.stop.abort();
    rest();
  };
  /** The turn, while the page still stands where the guide left it. */
  const inTurn = () => {
    if (!turn || turn.stop.signal.aborted || session.cursor() !== turn.at) throw new Stopped();
    return turn;
  };
  const unwatch = view.subscribe(() => {
    if (turn && view.getState().cursor !== turn.at) halt();
  });
  /** A step is the guide's own when it was added right after the last one. Anything else means the person was faster. */
  const landed = (now: NonNullable<typeof turn>, { ok, commit }: Landed) => {
    if (!ok || commit?.parent !== now.at) return false;
    now.at = commit.id;
    return true;
  };

  const tools = vizAsTools(session, { as: 'agent', notes: true, selectionActors: true });
  const shown = { pointer, views, hover: hover.set, signal };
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
    /** The step this path keeps under a name. */
    kept(label: string) {
      const { commits, cursor, bookmarks } = view.getState();
      const named = new Set(bookmarks.filter((bookmark) => plain(bookmark.label) === label).map(bookmarkTarget));
      return branchPathOf(commits, cursor).findLast(({ id }) => named.has(id));
    },
    /** Ask for a yes before anything on a chart changes. */
    askFirst: false,
    /** The chart publishes which step it has drawn. A read of any other step is refused. */
    picture(cursor: string | null) {
      pictured = `at ${cursor ?? 'the start'}`;
    },
    /** Gives one answer as a turn. True when it was finished, false when it was stopped on the way. */
    async answer(work: () => Promise<void>): Promise<boolean> {
      turn = { at: session.cursor(), stop: new AbortController() };
      try {
        await work();
        return true;
      } catch (error) {
        if (error instanceof Stopped) return false;
        throw error;
      } finally {
        turn = undefined;
      }
    },
    /** Takes the guide off the charts. What it has done so far stays. */
    stop: halt,
    /** One change to a chart, shown on the chart, then the page brought up to date. Answers with the step it landed. */
    async act(args: Record<string, unknown>): Promise<string> {
      const now = inTurn();
      const own = landed(now, (await (desk.askFirst ? asking : free).call('viz.dispatch', args)) as unknown as Landed);
      await view.refresh();
      await drawn();
      if (!own) throw new Stopped();
      return inTurn().at!;
    },
    /**
     * A finding is kept as a bookmark on the step in view, and a note whose words link to that same step: the one
     * whose picture they were read from. Neither has a place on a chart.
     */
    async keep(label: string, words: (step: string) => string): Promise<void> {
      const now = inTurn();
      if (now.at === null) throw new Stopped();
      const text = words(now.at);
      const name = numbered(label, view.getState().bookmarks.map((bookmark) => bookmark.label));
      const own = (await tools.call('viz.bookmark', { label: name })).ok && landed(now, (await tools.call('viz.note', { text, intent: 'write the finding down' })) as unknown as Landed);
      await view.refresh();
      if (!own) throw new Stopped();
    },
    /** The numbers on the screen now, as the guide's own tool reads them. */
    async read(chart: ChartId): Promise<{ snapshot: string; marks: readonly Mark[] }> {
      inTurn();
      const answer = (await screen.call('chart_context', {})) as {
        ok: boolean;
        snapshot: string;
        charts: readonly { chart: string; title: string }[];
        marks: readonly Mark[];
      };
      if (!answer.ok) throw new Stopped();
      inTurn();
      const id = answer.charts.find((entry) => entry.title === TITLES[chart])?.chart;
      return { snapshot: answer.snapshot, marks: answer.marks.filter((mark) => mark.chart === id) };
    },
    /** Moves the arrow over some bars. It changes nothing and adds no step, so a bar it could not show stops nothing. */
    async pointAt(snapshot: string, marks: readonly Mark[]): Promise<void> {
      for (const { mark } of marks) {
        inTurn();
        await screen.call('point_at_mark', { snapshot, mark });
      }
      inTurn();
    },
    /** Lifts the arrow and its label off the charts, once an answer has been read. */
    rest,
    close() {
      turn?.stop.abort();
      unwatch();
      pointer.dispose();
      screen.dispose();
      view.dispose();
    },
  };
  return desk;
}

export type Desk = ReturnType<typeof openDesk>;
