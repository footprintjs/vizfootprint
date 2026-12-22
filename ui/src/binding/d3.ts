import { available, copyBar, invalidRows, MAX_SCREEN_ROWS, text, type Datum, type ScreenMark } from '../contract/locate.js';
import { painted } from './paint.js';
import type { BoundDescription, ChartContextAdapter, ContextSink } from './types.js';

/** The public selection.each contract. D3 supplies the bound datum and calls with the mark as this. */
export interface D3Selection<D> {
  each(visit: (this: Element, datum: D) => void): unknown;
}

export interface D3Options<D> extends Pick<BoundDescription, 'channels' | 'title'> {
  /** `'network'` is experimental. Its marks are the nodes, and a node's measure is the number of edges that touch it. */
  readonly kind: 'bar' | 'line' | 'scatter' | 'network';
  /** Pure projection of a drawn value. Return undefined for an undrawn or clipped datum.
   * Use a stable, private key from the datum. Only label, measure and outline can be shared.
   * A scatter's measure is read out with its plain digits unless the datum says plain: false. */
  readonly mark: (datum: D) => Datum | undefined;
}

/** Overrides for this draw only. omitted counts rows already left out before the join. */
export type D3Description = Partial<Pick<BoundDescription, 'title' | 'channels' | 'omitted'>>;

export type D3Adapter<D> = ChartContextAdapter & {
  /** Invalidate before binding new data. Call the returned function once the join has settled. */
  begin(): (root: SVGSVGElement | SVGGElement | null, selection: D3Selection<D>, description?: D3Description) => void;
};

const svg = 'http://www.w3.org/2000/svg';
/** The elements a mark of each kind may be. A node is a circle or a box. */
const TAGS: Readonly<Record<D3Options<unknown>['kind'], readonly string[]>> = { bar: ['rect'], line: ['circle'], scatter: ['circle'], network: ['circle', 'rect'] };

function picture<D>(
  root: Element | null, selection: D3Selection<D>, { kind, mark: project }: Pick<D3Options<D>, 'kind' | 'mark'>,
  omitted: number, current: () => boolean,
) {
  if (!Number.isSafeInteger(omitted) || omitted < 0) return;
  const marks: ScreenMark[] = [];
  const keys = new Set<string>();
  const nodes = new Set<Element>();
  let visited = 0;
  try {
    if (!root || root.namespaceURI !== svg || !['svg', 'g'].includes(root.localName) || !available(root)) return;
    selection.each(function (d) {
      // D3 each has no break. Stop a dense or superseded join before another projection.
      if (++visited > MAX_SCREEN_ROWS || !current()) throw Error();
      const row = project(d);
      if (row === undefined) { omitted++; return; }
      const { key, label, measure, outline = 'none', plain = kind === 'scatter', mean } = row;
      if (!text(key) || keys.has(key) || nodes.has(this) || this.namespaceURI !== svg ||
          !TAGS[kind].includes(this.localName) || !root.contains(this) || !available(this) || !painted(this)) throw Error();
      keys.add(key);
      nodes.add(this);
      marks.push({ ...copyBar({ label, measure, outline, plain, mean }), key, element: this });
    });
  } catch {
    // Never forward a partial join or a host exception containing row data.
    return;
  }
  if (!current() || !Number.isSafeInteger(omitted) || invalidRows(marks)) return;
  return { element: root, marks, omitted };
}

/**
 * Attach once, then call begin() before each data join. Pass the mounted SVG or group
 * and the merged selection of rect bars, circle markers or a network's nodes after painting. Omit clipped
 * or zero-area marks. For a transition, settle only after transition.end() resolves.
 * An interrupted draw stays unavailable. Dispose the binding when the chart is removed.
 */
export function d3Adapter<D>({ kind, title, channels, mark }: D3Options<D>): D3Adapter<D> {
  if (!Object.hasOwn(TAGS, kind)) throw Error('Unsupported D3 chart kind');
  let mounted: { sink: ContextSink } | undefined;
  let generation = 0;
  const attach: ChartContextAdapter = sink => {
    if (mounted) throw Error('D3 adapter already mounted');
    const mount = { sink };
    mounted = mount;
    return () => {
      if (mounted !== mount) return;
      mounted = undefined;
      generation++;
      sink.dispose();
    };
  };
  const begin: D3Adapter<D>['begin'] = () => {
    const version = ++generation;
    const current = () => version === generation;
    const owner = mounted;
    owner?.sink.invalidate();
    let settled = false;
    return (root, selection, description) => {
      if (!owner || settled || !current()) return;
      settled = true;
      const { title: name = title, channels: axes = channels, omitted = 0 } = description ?? {};
      const read = () => picture(root, selection, { kind, mark }, omitted, current);
      const frame = read();
      if (!frame) return;
      owner.sink.commit({ kind, title: name, channels: axes, marks: frame.marks.length, omitted: frame.omitted }, () => {
        // A later join may reuse the very same nodes before the new marks have landed.
        if (!current()) return;
        const live = read();
        if (!live || live.omitted !== frame.omitted || live.marks.length !== frame.marks.length) return;
        if (frame.marks.every((old, i) => {
          const row = live.marks[i]!;
          return old.element === row.element && old.key === row.key && old.label === row.label &&
            old.measure === row.measure && old.outline === row.outline;
        })) return live;
      });
    };
  };
  return Object.assign(attach, { begin });
}
