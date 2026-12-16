/**
 * The live section: two charts from the library, the steps between them, and a guide that uses
 * the same tools an agent would. Whatever the visitor presses lands in the same list.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  BranchPill,
  PathsModal,
  ProseText,
  SelectionChips,
  TimeTravelBar,
  VizBar,
  savedRowsWhen,
  usePhraseLinking,
  useSessionView,
  useTimeTravel,
  useViewInteractions,
} from 'vizfootprint-ui';
import { ROWS, flightBars, shareBars, type SplitBy } from './bars.ts';
import { openDesk, type Asked } from './desk.ts';
import { glideTo } from './glideTo.ts';
import { QUESTIONS, ask, type QuestionId } from './guide.ts';
import { Hook } from './Hook.tsx';
import { FLOWN, QUESTION, SHARE, TITLES, inkOf } from './names.ts';
import { Story } from './Story.tsx';
import { isWriting, stepsOf, type Step } from './thread.ts';

const WHO = { agent: 'Guide', user: 'You' } as const;
/** How long the arrow stays on the chart after an answer. */
const ARROW_STAYS = 1600;

/** The room a chart has been given, so its words keep their size. */
function useRoom(): readonly [RefObject<HTMLDivElement>, { width: number; height: number }] {
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ width: 360, height: 340 });
  useLayoutEffect(() => {
    const el = box.current!;
    const read = () => {
      const { clientWidth: width, clientHeight: height } = el;
      if (width && height) setRoom((was) => (was.width === width && was.height === height ? was : { width, height }));
    };
    read();
    const seen = new ResizeObserver(read);
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return [box, room];
}

export default function LiveDesk() {
  const [said, setSaid] = useState('');
  const [asked, setAsked] = useState<Asked>();
  const desk = useMemo(() => openDesk({ announce: setSaid, onAsk: setAsked }), []);
  const { view, hover, locators, screen } = desk;
  useEffect(() => {
    void view.refresh();
    return () => desk.close();
  }, [desk, view]);

  const state = useSessionView(view);
  const time = useTimeTravel(view, { skip: isWriting });
  const share = useViewInteractions(view, SHARE, { hover });
  const flown = useViewInteractions(view, FLOWN, { hover });
  const linking = usePhraseLinking(hover, desk.session, [], savedRowsWhen(state));
  const split = (state.encodings?.[SHARE]?.x ?? 'airline') as SplitBy;

  // The charts are drawn: from here on the guide may read them at this step.
  useLayoutEffect(() => desk.picture(state.cursor), [desk, state.cursor]);

  const { explore } = time.model;
  const steps = stepsOf(
    state,
    explore.bars.map(({ id }) => id),
  );
  // A note is a step of the record too, left off the rail: standing on it is standing on the step it belongs to.
  const here = (explore.at ?? explore.cursorGap ?? 0) - 1;
  const current = steps[here];
  const currentId = current?.id;

  const [done, setDone] = useState<readonly QuestionId[]>([]);
  const [busy, setBusy] = useState(false);
  const [missed, setMissed] = useState(false);
  const [askFirst, setAskFirst] = useState(false);
  const [told, setTold] = useState(false);
  const [paths, setPaths] = useState(false);
  desk.askFirst = askFirst;

  const resting = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(resting.current), []);
  const run = useCallback(
    async (id: QuestionId) => {
      clearTimeout(resting.current);
      setBusy(true);
      setMissed(false);
      try {
        if (view.getState().viewingPast) await view.returnToNow();
        const answered = await ask(desk, id);
        setMissed(!answered);
        if (answered) setDone((before) => [...before.filter((other) => other !== id), id]);
      } finally {
        setBusy(false);
        resting.current = setTimeout(() => desk.rest(), ARROW_STAYS);
      }
    },
    [desk, view],
  );

  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = list.current!;
    const card = el.querySelector<HTMLElement>('[aria-current="step"]');
    if (!card) return;
    const over = card.offsetTop + card.offsetHeight + 16 - el.clientHeight;
    const top = Math.min(card.offsetTop - 12, Math.max(over, Math.min(el.scrollTop, card.offsetTop - 12)));
    el.scrollTo({ top, behavior: 'smooth' });
  }, [currentId, current?.note?.text, steps.length, busy]);

  const cardBox = () => list.current?.querySelector('[aria-current="step"]')?.getBoundingClientRect();
  const barBox = () => {
    if (!current) return undefined;
    const { change } = current;
    const port = locators.get(change.on);
    if ('field' in change && change.picked.length) {
      const bars = ROWS.filter((row) => change.picked.includes(row[change.field])).map(({ id }) => port?.locate({ kind: 'mark', mark: { by: 'row', id } }));
      const boxes = bars.flatMap((place) => (place?.found && place.kind === 'box' ? [place.box] : []));
      if (boxes.length) return boxes.reduce((tall, box) => (box.height > tall.height ? box : tall));
    }
    return root.current?.querySelector(`[data-chart="${change.on}"] .desk-title`)?.getBoundingClientRect();
  };

  const next = QUESTIONS.find(({ id }) => !done.includes(id));
  const chartProps = { colorOf: inkOf, columns: state.columns?.flights ?? [] };
  const [shareBox, shareRoom] = useRoom();
  const [flownBox, flownRoom] = useRoom();

  const card = (step: Step, n: number) => (
    <li key={step.id} className="desk-step" data-by={step.by} data-later={n - 1 > here} aria-current={step.id === currentId ? 'step' : undefined}>
      <button type="button" className="desk-go" disabled={busy} onClick={() => void view.seek(step.id)} title="Go to this step">
        <span className="desk-n">{n}</span>
        <b>{WHO[step.by]}</b>
        <span>{step.did}</span>
      </button>
      {step.note && (
        <p className="vzf-words">
          <ProseText text={step.note.text} refs={step.note.refs} linking={linking} onSeek={(id) => view.seek(id)} />
        </p>
      )}
    </li>
  );

  return (
    <div className="desk" ref={root} aria-busy={busy}>
      <Hook
        within={root}
        stamp={[currentId, split, state.cursor, shareRoom.width, shareRoom.height, flownRoom.width].join()}
        from={cardBox}
        to={barBox}
        by={current?.by ?? 'agent'}
      />

      <section className="desk-chart vzf" data-theme="light" data-chart={SHARE} aria-label={TITLES[SHARE]}>
        <header>
          <h3 className="desk-title">{TITLES[SHARE]}</h3>
          <div className="desk-split" role="group" aria-label="Show the share of delayed flights">
            {(['airline', 'airport'] as const).map((field) => (
              <button
                key={field}
                type="button"
                // The chart's control for its x field: the arrow presses the choice that is not in force.
                {...(split !== field && { role: 'button', 'data-axis-channel': 'x' })}
                aria-pressed={split === field}
                aria-disabled={busy || undefined}
                onClick={() => !busy && split !== field && void view.reencode(SHARE, 'x', field)}
              >
                By {field}
              </button>
            ))}
          </div>
        </header>
        <div className="desk-plot" ref={shareBox}>
          <VizBar
            {...chartProps}
            {...shareRoom}
            viewId={SHARE}
            field="airline"
            encoding={{ x: split, category: split }}
            {...(split === 'airport' && { groupField: 'airline' })}
            data={shareBars(split, share.keep)}
            measure={{ field: 'share', label: 'Delayed', unit: '%' }}
            selection={share.selection}
            onEmit={busy ? undefined : share.onEmit}
            onReencode={(viewId, _channel, field) => void view.reencode(viewId, 'x', field)}
            hover={share.hover}
            locate={locators.get(SHARE)}
            markScreen={screen.marks(SHARE)}
            ariaLabel={`${TITLES[SHARE]}, percent, by ${split}`}
          />
        </div>
      </section>

      <div className="desk-talk vzf" data-theme="light">
        <p className="desk-question">{QUESTION}</p>
        <ol className="desk-steps" ref={list}>
          {steps.map((step, i) => card(step, i + 1))}
          {steps.length === 0 && <li className="desk-empty">No steps yet. Ask the guide, or press any bar. Each step shows up here and hooks onto its chart.</li>}
        </ol>
        <div className="desk-ask">
          {missed && <p className="desk-or">The guide stopped there. Nothing more was changed.</p>}
          {asked ? (
            <div className="desk-yes" role="alertdialog" aria-label="The guide is asking first">
              <p>The arrow is waiting on the chart. Go ahead?</p>
              <button type="button" className="desk-chip is-next" onClick={() => asked.answer(true)} autoFocus>
                Yes
              </button>
              <button type="button" className="desk-chip" onClick={() => asked.answer(false)}>
                No
              </button>
            </div>
          ) : (
            <>
              {next && (
                <button type="button" className="desk-chip is-next" disabled={busy} onClick={() => void run(next.id)}>
                  {busy ? 'Watch the charts…' : next.ask}
                </button>
              )}
              {next?.or && !busy && split === 'airline' && <p className="desk-or">{next.or}</p>}
              {done.length > 0 && (
                <button type="button" className={`desk-chip${next ? '' : ' is-next'}`} disabled={busy} aria-expanded={told} onClick={() => setTold(!told)}>
                  {told ? 'Hide the story' : 'Tell it as a story'}
                </button>
              )}
            </>
          )}
          <label className="desk-first">
            <input type="checkbox" checked={askFirst} disabled={busy} onChange={(event) => setAskFirst(event.target.checked)} /> Ask me before you change a chart
          </label>
        </div>
      </div>

      <section className="desk-chart vzf" data-theme="light" data-chart={FLOWN} aria-label={TITLES[FLOWN]}>
        <header>
          <h3 className="desk-title">{TITLES[FLOWN]}</h3>
        </header>
        <div className="desk-plot" ref={flownBox}>
          <VizBar
            {...chartProps}
            {...flownRoom}
            viewId={FLOWN}
            field="airport"
            groupField="airline"
            data={flightBars(flown.keep)}
            measure={{ field: 'flights', label: 'Flights' }}
            selection={flown.selection}
            onEmit={busy ? undefined : flown.onEmit}
            hover={flown.hover}
            locate={locators.get(FLOWN)}
            markScreen={screen.marks(FLOWN)}
            ariaLabel={`${TITLES[FLOWN]} by airport and airline`}
          />
        </div>
      </section>

      <div className="desk-foot vzf" data-theme="light">
        <SelectionChips
          selections={state.selections}
          labels={TITLES}
          onClear={(viewId) => void view.clear(viewId)}
          onSetPolarity={(viewId, exclude) => void view.setPolarity(viewId, exclude)}
          readOnly={busy}
        />
        <TimeTravelBar {...time} showBookmark={false} {...(state.paths.list.length > 1 && { pathPill: <BranchPill paths={state.paths} onClick={() => setPaths(true)} /> })} />
        <PathsModal
          open={paths}
          onClose={() => setPaths(false)}
          paths={state.paths}
          cursor={state.cursor}
          onSwitch={(name) => {
            void view.switchPath(name);
            setPaths(false);
          }}
        />
      </div>

      {told && (
        <Story
          state={state}
          steps={steps}
          onSeek={(id) => {
            void view.seek(id);
            glideTo(root.current);
          }}
        />
      )}
      <p className="desk-said" aria-live="polite">
        {said}
      </p>
    </div>
  );
}
