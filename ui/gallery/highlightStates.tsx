/**
 * THE HIGHLIGHTED PART, in its three states, on a bar chart and a histogram, in
 * both themes — the figures of the gallery's `/highlight` page (`highlight.tsx`
 * mounts this; it is its own file so a unit test can draw it without a page).
 *
 * Each figure goes through the door a host uses: rows with a second count on a
 * named field, and `barRenderer` / `histogramRenderer` told that name with
 * `highlightCountField`. The three states are three sets of rows, nothing else:
 *
 *   - NO HIGHLIGHT   the field is on no row                 → the ordinary chart
 *   - PART KNOWN     every row carries a count in 0..total  → muted total, solid part, `N of T`
 *   - PART NOT KNOWN some rows carry nothing, or a value the chart cannot read
 *                    (a string, a negative number, more than the total)
 *                                                           → the muted total under a hatch, `? of T`; the count of such marks is in the chart's name
 *
 * The third row of each theme is the bar chart again under a host palette that
 * holds a pale yellow (`#ffd400`) and a near-black: the solid part and its muted
 * total differ by less than 3:1 for the yellow, and the ink line at the top of
 * the part is what still shows where the part ends (`src/charts/share/README.md`).
 *
 * Under them, THE HARD PLACES FOR A HATCH: one histogram of eight bins, seven
 * of them not known, drawn three times. On a whole pixel; half a pixel down,
 * where a chart under one line of the library's own text stands; and in a
 * `<ChartFrame>` whose box is 322.66 by 257.5px, which draws the chart at
 * 0.998 of its size. A hatch at 45° was faint in the second and of two
 * strengths in the third; the three must look alike. The page's own line
 * heights are left as the stylesheet gives them, fractions and all.
 */
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { ChartFrame, RENDERER_PROTOCOL_VERSION, VizHistogram, VizTheme, barRenderer, emptySelection, histogramRenderer, slateDark, slateLight } from '../src/index.js';
import type { MountedRenderer, RenderRow, Renderer, ThemeTokens } from '../src/index.js';

const SIZE = { width: 340, height: 250 };
/** The field the host's second count rides on. */
const FIELD = 'bright';

/** What the host sent for one mark: a count, or `undefined` for a row that carries nothing. */
type Sent = unknown;
export interface HighlightState {
  readonly id: 'none' | 'known' | 'unknown';
  readonly title: string;
  readonly said: string;
  readonly bars: readonly Sent[];
  readonly bins: readonly Sent[];
}

const BARS = [
  { category: 'Casual', count: 40 },
  { category: 'Formal', count: 30 },
  { category: 'Sport', count: 22 },
  { category: 'Kids', count: 9 },
] as const;
const BINS = [4, 9, 14, 11, 6].map((count, i) => ({ x0: 10 * i, x1: 10 * i + 10, count }));
const PALETTE: Record<string, string> = { Casual: '#ffd400', Formal: '#101826', Sport: '#d1495b', Kids: '#2e86ab' };

export const STATES: readonly HighlightState[] = [
  { id: 'none', title: 'No highlight', said: 'the field is on no row', bars: [undefined, undefined, undefined, undefined], bins: [undefined, undefined, undefined, undefined, undefined] },
  { id: 'known', title: 'Part known', said: 'every row carries a count from 0 to its total', bars: [12, 30, 0, 1], bins: [1, 3, 14, 0, 2] },
  { id: 'unknown', title: 'Part not known for some', said: 'a row carries nothing, a string, a negative number, or more than its total', bars: [12, undefined, 'n/a', 25], bins: [1, undefined, 14, -2, 'x'] },
];

const withSent = (row: RenderRow, sent: Sent): RenderRow => (sent === undefined ? row : { ...row, [FIELD]: sent });
const noop = (): void => {};
const CALLBACKS = { emit: noop, hover: noop, reencodeRequest: noop, navigate: noop };

/** One renderer, mounted where a host mounts it, drawn once with its rows. */
function Figure({ renderer, rows, encodings }: { readonly renderer: Renderer; readonly rows: readonly RenderRow[]; readonly encodings: Record<string, string> }): JSX.Element {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current!;
    // A renderer draws synchronously into a root of its own, which React refuses while it is still
    // committing THIS tree — so the mount (and the unmount) wait one microtask, as a host's would
    // that is not React at all.
    let mounted: MountedRenderer | undefined;
    let wanted = true;
    queueMicrotask(() => {
      if (!wanted) return;
      mounted = renderer.mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'highlight', callbacks: CALLBACKS });
      mounted.update({ rows, encodings, selection: emptySelection('highlight'), hover: null, theme: {}, size: SIZE });
    });
    return () => {
      wanted = false;
      queueMicrotask(() => mounted?.unmount());
    };
  }, [renderer, rows, encodings]);
  return <div ref={host} style={SIZE} />;
}

const RENDERERS = {
  bar: barRenderer({ highlightCountField: FIELD }),
  histogram: histogramRenderer({ highlightCountField: FIELD }),
  palette: barRenderer({ highlightCountField: FIELD, colorOf: (category) => PALETTE[category] ?? '#888888' }),
} as const;
const CATEGORY = { category: 'category' };
const X = { x: 'price' };
const ROWS = STATES.map((state) => ({
  bars: BARS.map((row, i) => withSent(row, state.bars[i])),
  bins: BINS.map((row, i) => withSent(row, state.bins[i])),
}));

const sentWords = (sent: readonly Sent[]): string => sent.map((s) => (s === undefined ? '—' : JSON.stringify(s))).join(' · ');

function ThemeBlock({ name, mode, tokens }: { readonly name: string; readonly mode: 'light' | 'dark'; readonly tokens: ThemeTokens }): JSX.Element {
  return (
    <VizTheme tokens={tokens} mode={mode}>
      <section className="vzf" data-theme-block={mode} style={{ padding: '16px 20px 24px' }}>
        <h2 style={{ margin: '0 0 12px', fontSize: '1.1em' }}>{name}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${String(STATES.length)}, ${String(SIZE.width)}px)`, gap: '8px 24px' }}>
          {STATES.map((state) => (
            <div key={state.id} data-state-heading={state.id}>
              <strong>{state.title}</strong>
              <div style={{ color: 'var(--vzf-ink-soft)', fontSize: '0.85em' }}>{state.said}</div>
            </div>
          ))}
          {STATES.map((state, i) => (
            <figure key={state.id} data-figure={`bar-${state.id}`} style={{ margin: 0 }}>
              <Figure renderer={RENDERERS.bar} rows={ROWS[i]!.bars} encodings={CATEGORY} />
              <figcaption style={{ fontSize: '0.8em', color: 'var(--vzf-ink-soft)' }}>bar · sent: {sentWords(state.bars)}</figcaption>
            </figure>
          ))}
          {STATES.map((state, i) => (
            <figure key={state.id} data-figure={`histogram-${state.id}`} style={{ margin: 0 }}>
              <Figure renderer={RENDERERS.histogram} rows={ROWS[i]!.bins} encodings={X} />
              <figcaption style={{ fontSize: '0.8em', color: 'var(--vzf-ink-soft)' }}>histogram · sent: {sentWords(state.bins)}</figcaption>
            </figure>
          ))}
          {STATES.map((state, i) => (
            <figure key={state.id} data-figure={`palette-${state.id}`} style={{ margin: 0 }}>
              <Figure renderer={RENDERERS.palette} rows={ROWS[i]!.bars} encodings={CATEGORY} />
              <figcaption style={{ fontSize: '0.8em', color: 'var(--vzf-ink-soft)' }}>bar, host palette · sent: {sentWords(state.bars)}</figcaption>
            </figure>
          ))}
        </div>
        <HardPlaces mode={mode} />
      </section>
    </VizTheme>
  );
}

/** The eight marks of the hard places: the first is sent 0 and the other seven nothing, so those seven are not known. */
const HARD_BINS = [40, 31, 22, 37, 26, 34, 29, 38].map((count, i) => ({ x0: 10 * i, x1: 10 * i + 10, count, ...(i === 0 ? { highlightCount: 0 } : {}) }));
/** The box of the third hard place: not a whole number of pixels either way, as a fluid grid cell under a caption is. */
export const FRAME_BOX = { width: '322.66px', height: '257.5px' } as const;
export const HARD_PLACES = [
  { id: 'whole', words: 'on a whole pixel' },
  { id: 'half', words: 'half a pixel down' },
  { id: 'frame', words: 'in a ChartFrame of 322.66 × 257.5px: drawn at 0.998 of its size' },
] as const;

const hardChart = (viewId: string, width: number, height: number): JSX.Element => <VizHistogram viewId={viewId} field="price" width={width} height={height} data={HARD_BINS} />;

/**
 * Puts its content `fraction` of a pixel below a whole one, whatever stands
 * above it: it reads where the layout put it and pads the rest. A host's
 * layout does this by accident; the page does it on purpose.
 */
function Placed({ fraction, children }: { readonly fraction: number; readonly children: ReactNode }): JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    const top = el.getBoundingClientRect().top;
    el.style.paddingTop = `${String((((fraction - top) % 1) + 1) % 1)}px`;
  }, [fraction]);
  return <div ref={box}>{children}</div>;
}

function HardPlaces({ mode }: { readonly mode: string }): JSX.Element {
  return (
    <div data-hard-places={mode} style={{ display: 'grid', gridTemplateColumns: `repeat(${String(HARD_PLACES.length)}, ${String(SIZE.width)}px)`, gap: '8px 24px', marginTop: 16 }}>
      <strong style={{ gridColumn: '1 / -1' }}>Hard places for a hatch: eight bins, seven not known</strong>
      {HARD_PLACES.map((place) => (
        <figure key={place.id} data-hard-place={place.id} style={{ margin: 0 }}>
          {place.id === 'frame' ? (
            <div style={{ display: 'flex', flexDirection: 'column', ...FRAME_BOX }}>
              <ChartFrame>{(size) => hardChart(`hard-${mode}-${place.id}`, size.width, size.height)}</ChartFrame>
            </div>
          ) : (
            <Placed fraction={place.id === 'half' ? 0.5 : 0}>{hardChart(`hard-${mode}-${place.id}`, SIZE.width, SIZE.height)}</Placed>
          )}
          <figcaption style={{ fontSize: '0.8em', color: 'var(--vzf-ink-soft)' }}>histogram · {place.words}</figcaption>
        </figure>
      ))}
    </div>
  );
}

/** Both themes, one under the other: three states across, bar · histogram · bar with a host palette down. */
export function HighlightStates(): JSX.Element {
  return (
    <div data-page="highlight">
      <ThemeBlock name="Light theme" mode="light" tokens={slateLight} />
      <ThemeBlock name="Dark theme" mode="dark" tokens={slateDark} />
    </div>
  );
}
