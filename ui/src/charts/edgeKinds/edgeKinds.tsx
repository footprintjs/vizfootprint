/**
 * THE KINDS OF EDGES AS ONE PART A NETWORK CHART IS HANDED. The chart asks it for the look and the words of an edge
 * and lets it put the legend under the drawing. So a chart that has no kinds loads none of this. See `./README.md`.
 */
import { useEffect, useRef, type JSX, type ReactNode } from 'react';
import type { ChartEmission } from 'vizfootprint/selection';
import { ownClause } from '../../binding/network/chosen.js';
import { cellOf } from '../../contract/rowValues.js';
import type { RenderSelection } from '../../contract/types.js';
import { announce } from '../../primitives/announce.js';
import { sameValue } from '../../primitives/heldValues.js';
import { clickEmission } from '../../primitives/pointSelect.js';
import { clipToWidth, columnsOf, columnsOfCharacter, linesToWidth } from '../../primitives/scales.js';
import { selectedSet } from '../../primitives/useSelection.js';
import { LEGEND_LIMIT } from '../legend/counts.js';
import { LegendBand, type LegendItem } from '../legend/LegendBand.js';
import { LEGEND_CHAR, LEGEND_ROW, layoutLegend, LINE_SWATCH } from '../legend/layout.js';
import { PAD } from '../VizNetwork/layout.js';
import { kindClass } from '../VizNetwork/marks.js';
import type { NetworkEdge } from '../VizNetwork/types.js';
import { heldCells, kindName, kindsTogether, kindWords, readKinds, SEVERAL_KINDS, sharedLines } from './kinds.js';
import type { EdgeKindsOptions, NetworkEdgeKind, NetworkEdgeKinds } from './types.js';

/**
 * Experimental. Edges of several kinds, each with its own line, and a legend. Hand it to `VizNetwork` as `edgeKinds`.
 * Keep it outside your component or in `useMemo`: a new one draws every edge again.
 *
 * ```tsx
 * const kinds = edgeKinds({ field: 'how', looks: { van: { label: 'By van' }, bike: { label: 'By bike', line: 'dashed', light: true } } });
 * <VizNetwork {...props} edgeKinds={kinds} />
 * ```
 */
export function edgeKinds({ field, label = field, looks = {}, names = [], emit }: EdgeKindsOptions): NetworkEdgeKinds {
  const cellIn = ({ row }: NetworkEdge): unknown => (row === undefined ? undefined : cellOf(row, field));
  return {
    field, ...(emit && { emit }),
    read(edges, textScale, several = false) {
      const cells = edges.map(cellIn);
      const { kinds, of } = readKinds(looks, names, cells);
      const kindOf = (row: number) => of(cells[row]);
      const mixed = several && kinds.length > 1, most = LEGEND_LIMIT - Number(mixed);
      const shown = kinds.length > most ? kinds.slice(0, most - 1) : kinds;
      const more = kinds.length - shown.length;
      /** The entries after the kinds. Neither is a kind, so neither takes a press. */
      const rest: readonly LegendItem[] = [
        ...(more ? [{ key: 'more', text: `and ${more} more`, name: `and ${more} more kinds` }] : []),
        ...(mixed ? [{ key: 'several', text: SEVERAL_KINDS.label, name: SEVERAL_KINDS.label, line: strokeOf(SEVERAL_KINDS) }] : []),
      ];
      const spaceAbove = (apart: boolean) => (apart && kinds.length ? ABOVE : 0);
      const shared = sharedLines(kinds), letter = LEGEND_CHAR * textScale;
      const layout = (width: number) => {
        // a name is cut to its room, and whole in the accessible name of its entry and of each edge
        const texts = [...shown.map((kind) => kind.label), ...rest.map(({ text }) => text)].map((text) => clipToWidth(text, width - LINE_SWATCH, letter, columnsOfCharacter).text);
        const { items, height } = layoutLegend(texts, width, LINE_SWATCH, (text) => columnsOf(text) * textScale);
        // a sentence is never cut: it takes the rows it needs
        const notes = shared.map((sentence) => {
          let at = 0;
          return linesToWidth(sentence, width, letter, Infinity).lines.map((line) => {
            at = sentence.indexOf(line, at) + line.length;
            return sentence[at] === ' ' ? `${line} ` : line; // a row may also end inside a word, and then nothing was taken out
          });
        });
        return { texts, items, notes, under: height * textScale, height: (height + notes.flat().length * LEGEND_ROW) * textScale };
      };
      const legend = (width: number, selection: RenderSelection | undefined, above: number) => {
        const { texts, items, notes, under, height } = layout(width - PAD.l - PAD.r), top = above + TOP;
        const entries = legendEntries({ field, kinds: shown, cells, emit, selection });
        return { height: above + height, drawn: (
          <>
            <LegendBand
              className="vzf-net-kinds" label={`kinds of edges by ${label}`} field={field} left={PAD.l} top={top} layout={items} scale={textScale}
              items={texts.map((text, i) => ({ ...entries[i] ?? rest[i - entries.length]!, text }))}
            />
            <SharedLines notes={notes} first={top + under + BASELINE * textScale} row={LEGEND_ROW * textScale} />
          </>
        ) };
      };
      return {
        kindOf,
        cellOf: (row) => cells[row],
        wordsOf: (row) => kindWords(kindOf(row)),
        under: (rows) => kindsTogether(rows.map(kindOf)),
        describe(network, drawn) {
          const counts = new Map<NetworkEdgeKind, number>();
          for (const kind of drawn.map(({ row }) => kindOf(row))) counts.set(kind, (counts.get(kind) ?? 0) + 1);
          return {
            ...network,
            // the names are values, so they go where a context that shares no values leaves them out. The counts stay
            channels: { ...network.channels, kind: { field, label, domain: kinds.map((kind) => kind.label) } },
            details: { edgesPerKind: kinds.map((kind) => counts.get(kind) ?? 0).join(', '), ...network.details },
          };
        },
        // a legend never takes more than half: a chart that is too small for both grows
        roomIn: (width, height, apart) => Math.max(height - spaceAbove(apart) - layout(width - PAD.l - PAD.r).height, height / 2),
        withLegend(drawing, { viewBox, width, selection, apart }) {
          if (kinds.length === 0) return { viewBox, drawn: drawing, under: null };
          const { height, drawn } = legend(width, selection, spaceAbove(apart));
          if (apart) {
            const under = <svg className="vzf-net-below" data-vzf-part="under" viewBox={`0 0 ${width} ${height}`} width={width} height={height}>{drawn}</svg>;
            return { viewBox, drawn: drawing, under };
          }
          const [left, top, across, down] = viewBox.split(' ').map(Number) as [number, number, number, number];
          const scale = width > 0 ? across / width : 1; // the drawing may be shown smaller than its pixels, and the legend is not
          return {
            under: null,
            viewBox: [left, top, across, down + height * scale].join(' '),
            drawn: (
              <>
                {/* what stands outside the window of the drawing is cut off there, and not drawn under the legend */}
                <svg x={left} y={top} width={across} height={down} viewBox={viewBox}>{drawing}</svg>
                <Beside transform={`translate(${left},${top + down}) scale(${scale})`} width={width} height={height}>{drawn}</Beside>
              </>
            ),
          };
        },
      };
    },
  };
}

/** The space above the legend, and from the top of a row to the foot of its letters, as the legend sets its own. */
const TOP = 2, BASELINE = 7.5;
/** More space above a legend that stands apart: between the edge of the map and the ring of a pressed entry. */
const ABOVE = 6;

/** The line of a kind in the legend, as {@link EdgeMark} draws it. */
const strokeOf = (kind: NetworkEdgeKind): NonNullable<LegendItem['line']> =>
  ({ className: `vzf-net-edge${kindClass(kind)}`, dash: kind.dash, ...(kind.line === 'double' && { gap: 'vzf-net-gap' }) });

/** The sentences under the entries. One text for each, whatever its rows, so an exported picture and a screen reader get the whole sentence. */
function SharedLines({ notes, first, row }: { readonly notes: readonly (readonly string[])[]; readonly first: number; readonly row: number }): JSX.Element[] {
  let at = 0;
  return notes.map((lines, i) => (
    <text key={i} className="vzf-tick vzf-legend-note">
      {lines.map((line, j) => <tspan key={j} x={PAD.l} y={first + at++ * row}>{line}</tspan>)}
    </text>
  ));
}

/** Under the drawing and inside its SVG, so an exported picture keeps it. A press here is the legend's: the drawing listens on the SVG and never hears of it. */
function Beside({ transform, width, height, children }: { readonly transform: string; readonly width: number; readonly height: number; readonly children: ReactNode }): JSX.Element {
  const own = useRef<SVGGElement | null>(null);
  useEffect(() => {
    const keep = (event: Event) => event.stopPropagation();
    const strip = own.current!;
    strip.addEventListener('pointerdown', keep);
    return () => strip.removeEventListener('pointerdown', keep);
  }, []);
  return <g ref={own} transform={transform}><rect width={width} height={height} fill="transparent" />{children}</g>;
}

interface Entries {
  readonly field: string;
  readonly kinds: readonly NetworkEdgeKind[];
  readonly cells: readonly unknown[];
  readonly emit: ((emission: ChartEmission) => void) | undefined;
  readonly selection: RenderSelection | undefined;
}

/**
 * One entry for each kind. A press sends the value the rows hold, or the one a selection holds, and never the text of
 * the entry: no row may hold that. No value stands for a blank or an odd cell, so those entries take no press.
 */
function legendEntries({ field, kinds, cells, emit, selection }: Entries): Omit<LegendItem, 'text'>[] {
  const values = heldCells(cells);
  const held = new Set(values.map(({ name }) => name));
  const odd = new Set(cells.map(kindName).filter((name) => name !== undefined && !held.has(name)));
  const set = selectedSet(undefined, ownClause(selection)?.field === field ? selection : undefined);
  return kinds.map((kind) => {
    const { name, label } = kind;
    const entry = { key: name === undefined ? 'none' : `kind ${name}`, line: strokeOf(kind) };
    if (!emit || name === undefined || odd.has(name)) return { ...entry, name: label };
    const here = values.filter((value) => value.name === name).map(({ cell }) => cell);
    const chosen = set.values.find((value) => (here.length ? here.some((cell) => sameValue(value, cell)) : kindName(value) === name));
    const member = chosen !== undefined;
    return { ...entry, action: {
      label: `select ${label}${member && set.exclude ? ' — excluded' : ''}`, pressed: member && !set.exclude,
      activate() {
        if (here.length === 1 || member) emit(clickEmission(field, here.length === 1 ? here[0] : chosen, set));
        else announce(here.length ? `${label} stands for ${here.length} different values that are written alike, so it cannot be selected from here.` : `No edge here is of the kind ${label} now, so it cannot be selected from here.`);
      },
    } };
  });
}
