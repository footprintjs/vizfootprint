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
 */
import { useEffect, useRef } from 'react';
import { RENDERER_PROTOCOL_VERSION, VizTheme, barRenderer, emptySelection, histogramRenderer, slateDark, slateLight } from '../src/index.js';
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
        {/* every line height is a whole number of pixels, so each chart stands on a whole pixel and its 1px lines are drawn on the pixel grid */}
        <h2 style={{ margin: '0 0 12px', fontSize: '1.1em', lineHeight: '24px' }}>{name}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${String(STATES.length)}, ${String(SIZE.width)}px)`, gap: '8px 24px' }}>
          {STATES.map((state) => (
            <div key={state.id} data-state-heading={state.id} style={{ lineHeight: '20px' }}>
              <strong>{state.title}</strong>
              <div style={{ color: 'var(--vzf-ink-soft)', fontSize: '0.85em' }}>{state.said}</div>
            </div>
          ))}
          {STATES.map((state, i) => (
            <figure key={state.id} data-figure={`bar-${state.id}`} style={{ margin: 0 }}>
              <Figure renderer={RENDERERS.bar} rows={ROWS[i]!.bars} encodings={CATEGORY} />
              <figcaption style={{ fontSize: '0.8em', lineHeight: '18px', color: 'var(--vzf-ink-soft)' }}>bar · sent: {sentWords(state.bars)}</figcaption>
            </figure>
          ))}
          {STATES.map((state, i) => (
            <figure key={state.id} data-figure={`histogram-${state.id}`} style={{ margin: 0 }}>
              <Figure renderer={RENDERERS.histogram} rows={ROWS[i]!.bins} encodings={X} />
              <figcaption style={{ fontSize: '0.8em', lineHeight: '18px', color: 'var(--vzf-ink-soft)' }}>histogram · sent: {sentWords(state.bins)}</figcaption>
            </figure>
          ))}
          {STATES.map((state, i) => (
            <figure key={state.id} data-figure={`palette-${state.id}`} style={{ margin: 0 }}>
              <Figure renderer={RENDERERS.palette} rows={ROWS[i]!.bars} encodings={CATEGORY} />
              <figcaption style={{ fontSize: '0.8em', lineHeight: '18px', color: 'var(--vzf-ink-soft)' }}>bar, host palette · sent: {sentWords(state.bars)}</figcaption>
            </figure>
          ))}
        </div>
      </section>
    </VizTheme>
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
