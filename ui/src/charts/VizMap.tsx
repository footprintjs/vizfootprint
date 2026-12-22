/**
 * `<VizMap>` — a self-contained SVG choropleth: the consumer passes a GeoJSON
 * FeatureCollection (`geo`, region name on a feature property), the data
 * column those names match (`regionField`), and one value per region (`data`
 * — in the canonical wiring the CONSUMER computes it as the row count per
 * region under the current crossfilter, the {@link VizBar} recompute pattern).
 * No tiles, no map library — pure SVG paths.
 *
 * PROJECTION (design call): a fitted equirectangular (plate carrée) — the
 * collection's lon/lat bounding box is scaled uniformly into the plot, with a
 * cos(mid-latitude) x-compression so east–west distances are not stretched at
 * higher latitudes. For the regional extents a dashboard choropleth shows,
 * this is visually faithful, deterministic, and zero-dependency; it is NOT a
 * world-scale conformal projection and does not claim to be.
 *
 * COLOR (design call, validator-backed): a QUANTIZED five-step single-hue
 * sequential ramp — teal, a hue deliberately absent from the semantic accent
 * palette (violet/azure/amber/green/rose/clay) so magnitude never impersonates
 * identity. The steps live on the `--vzf-seq-1..5` tokens with their own dark
 * values (high = brightest on dark — the anchor flips), so the SAME markup is
 * readable in both themes. Regions with NO rows get an honest neutral
 * (`--vzf-map-empty` + dashed outline) plus a tooltip note — never step 1 of
 * the ramp, which means "low", not "none".
 *
 * GESTURE: click a region → the R3 point emission `{ rawValue: the region's key,
 * encoding: { kind: 'point', field: regionField } }` (the emission contract
 * carries kind+field only — a chart never builds clauses). The selected
 * region wears the selection stroke; clicking it AGAIN emits the CLEARED
 * point (`rawValue: undefined` — the "no filter" state of the three-way
 * point split in src/data/types.ts), releasing the filter. Regions are
 * keyboard-focusable; Enter/Space selects; aria labels carry name + value.
 */
import { joinRegions } from './regions/join.js';
import { regionAppearance } from './regions/appearance.js';
import { regionPress } from './regions/press.js';
import { announce } from '../primitives/announce.js';
import { amountText } from '../primitives/amount.js';
import { noValueNote } from '../primitives/scales.js';
import { useMarkWarnings } from './frameWarnings/markWarnings.js';
import { MarginNotes } from './frameWarnings/MarginNotes.js';

import { useRef, type JSX, type ReactNode } from 'react';
import { PAD, plotOf, mapStamp, ringPicture, type MapSpace } from './mapSpace.js';
import { regionalFit } from './regionalFit.js';
import { observeRecord } from './recordRef.js';
import type { RecordRef } from '../compose/links/types.js';
import { useChartDescription } from '../chartContext/useChartDescription.js';
import type { ChartEmission } from 'vizfootprint/selection';
import type { RenderSelection } from '../contract/types.js';
import { clickEmission, toggleInSetEmission } from '../primitives/pointSelect.js';
import { inSet, markClass, selectedSet } from '../primitives/useSelection.js';
import { setAsDrawn } from '../primitives/heldValues.js';
import { SEQ_RAMP_STEPS } from '../primitives/scales.js';
import { regionIndex, usePlotLocator, type MarkAnswer } from './locate/index.js';
import { MAX_SCREEN_ROWS, type LocatePort, type MarkScreen } from '../contract/locate.js';
import { useMarkScreen, markOutline } from './markScreen.js';

/** A lon/lat ring: `[ [lon, lat], … ]`. */
export type GeoRing = readonly (readonly [number, number])[];

/** The two geometry kinds a choropleth region needs (holes supported via rings). */
export type GeoGeometry =
  | { readonly type: 'Polygon'; readonly coordinates: readonly GeoRing[] }
  | { readonly type: 'MultiPolygon'; readonly coordinates: readonly (readonly GeoRing[])[] };

export interface GeoFeature {
  readonly type: 'Feature';
  readonly properties?: Readonly<Record<string, unknown>>;
  readonly geometry: GeoGeometry;
}

export interface GeoFeatureCollection {
  readonly type: 'FeatureCollection';
  readonly features: readonly GeoFeature[];
}

/** One region's value under the current crossfilter (row count in the canonical wiring). */
export interface RegionDatum {
  readonly region: string;
  /** The region's key as the data holds it, when that is not text: `7`, where `region` is `"7"`. A press sends it. Absent, a press sends `region`. */
  readonly cell?: unknown;
  readonly value: number;
}

export interface VizMapProps {
  /** Optional projected camera and clip, shared with the layers in vizfootprint/ui/geo. */
  readonly mapSpace?: MapSpace;
  readonly overlay?: ReactNode;
  /** The chart's accessible name — the chart text layer's `altShort` lands here; absent = the chart names itself from its bindings. */
  readonly ariaLabel?: string;
  readonly viewId?: string;
  /** GeoJSON FeatureCollection; each feature's `properties[nameProperty]` is its region name. */
  readonly geo: GeoFeatureCollection;
  /** The DATA column whose values match the feature names (the point-emission field). */
  readonly regionField: string;
  /** The feature property carrying the region name. Default `'name'`. */
  readonly nameProperty?: string;
  /**
   * What the feature coordinates ARE. `'lonlat'` (default): degrees, fitted
   * equirectangular with cos(mid-latitude) x-compression, north up.
   * `'planar'`: already projected to a screen-like plane (us-atlas, any Albers
   * output) — fitted uniformly, y growing DOWN, no compression.
   */
  readonly coordinates?: 'lonlat' | 'planar';
  /** Value per region, consumer-computed (canonically: crossfiltered row count). */
  readonly data: readonly RegionDatum[];
  /** Counts (default) use neutral fill for zero. A nonnegative metric shows zero on the first ramp step. */
  readonly valueKind?: 'count' | 'metric';
  /** The unit word for tooltips/legend (default `'rows'`). */
  readonly valueLabel?: string;
  /** The selected region (controlled). Omit it and the outline derives from `selection`'s own point clause. */
  readonly selected?: string | null;
  /** The clause-addressable crossfilter selection — feeds the `selected` derivation. */
  readonly selection?: RenderSelection;
  readonly onEmit?: (emission: ChartEmission) => void;
  readonly width?: number;
  readonly height?: number;
  readonly className?: string;
  /**
   * The host's locate port (`../contract/locate.ts`): asked where a region is (by its name, as a category of
   * `regionField`), the chart answers the box round the path drawn for it, where a press in its middle lands on
   * that region. A map draws no axis, so a value has no place here.
   */
  readonly locate?: LocatePort;
  /** Read nonnegative values supplied for drawn regions from this mount. */
  readonly screen?: MarkScreen;
  /** Optional local preview binding. The input is the region key from the geometry. */
  readonly recordRef?: (region: string) => RecordRef | undefined;
}

export function VizMap(props: VizMapProps): JSX.Element {
  const {
    viewId = 'map',
    geo: shapes,
    regionField,
    nameProperty = 'name',
    data,
    valueKind = 'count',
    valueLabel = valueKind === 'metric' ? 'units' : 'rows',
    selection,
    onEmit,
    width = 420,
    height = 340,
  } = props;

  // explicit `selected` wins; otherwise the outline derives from the fold's own point OR match clause (SET-1)
  const set = selectedSet(props.selected, selection);
  const drawnSet = setAsDrawn(set, data.map(({ region, cell }) => ({ name: region, cell })));

  const { regions, max, measured, omitted, missingGeometry, unmatched, duplicates, ambiguous, note } =
    joinRegions(shapes.features, nameProperty, data);
  const plot = plotOf(width, height);
  const space = props.mapSpace;
  const project = space?.project ?? regionalFit({ ...shapes, features: regions.map(r => r.feature) }, plot, props.coordinates === 'planar');
  const mapped = regions.map(region => ({ ...region, ...ringPicture(region.feature, project, space) }));
  const visible = space ? mapped.filter(r => r.d) : mapped;
  let stamp: string | undefined;
  const revision = () => stamp ??= mapStamp(mapped, space);
  const { noValue, undrawn, groups, report } = useMarkWarnings([], { noValue: note ? 0 : omitted, undrawn: note });
  const measuredZero = valueKind === 'metric' && measured > 0 && max === 0;
  const title = props.ariaLabel ?? `${valueLabel} by ${regionField}`;
  // A neutral region still has a path. Only a positive legend has a numeric range.
  useChartDescription(() => ({
    viewId, kind: 'map', title,
    channels: {
      region: { field: regionField },
      color: { label: valueLabel, scale: 'quantized', domain: max > 0 ? [0, max] : undefined },
    },
    marks: visible.length, omitted, selection, outline: set,
    actions: onEmit && visible.length ? ['select'] : [],
    details: { coordinates: props.coordinates ?? 'lonlat', valueKind, measured, missingGeometry, unmatched, duplicates, ambiguous,
      mapRevision: revision(), projection: space?.projection, zoom: space?.zoom, clipped: mapped.length - visible.length },
  }));
  // WHERE IS IT ON SCREEN (`./locate`): a region by its name, read only when the host asks. Its box is the box
  // round its drawn path (D3's `path.bounds`), answered only where a press in that box's middle lands on the
  // region itself (`onTop`): on a crescent, an archipelago or a region with a lake at its middle the press would
  // land on the sea or on a neighbour, so that region is not answered. A map draws no axis: a value has no place here.
  const svgRef = useRef<SVGSVGElement | null>(null);
  const screenMark = useMarkScreen(props.screen, svgRef, ['map', viewId, regionField, valueLabel, valueKind, props.screen && revision()], data.length,
    shapes.features.length > MAX_SCREEN_ROWS ? 'context_too_large' : ambiguous ? 'ambiguous' : undefined);
  const regionsAt = regionIndex(mapped, visible);
  const regionBox = (name: string): MarkAnswer => {
    if (svgRef.current?.querySelector('[data-vzf-geography][transform]')) return { missing: 'not-answered' };
    return regionsAt.boxOf(name);
  };
  usePlotLocator(props.locate, svgRef, () => ({
    plot: { left: PAD.l, right: width - PAD.r, top: PAD.t, bottom: height - PAD.b },
    categoryField: regionField,
    mark: (mark) => (mark.by === 'category' ? regionBox(mark.category) : { missing: 'not-answered' }),
    // the region drawn on top at the point (the last path whose fill holds it) is the one a press there acts on
    onTop: (mark, at) => {
      return regionsAt.at(at)?.name === (mark as { readonly category: string }).category;
    },
  }));

  const emit = (region: string, additive: boolean): void => {
    // plain click: the selected region again CLEARS the point (rawValue undefined —
    // src/data's three-way split; null would mean "match SQL NULL"), another
    // region selects it; shift/⌘/ctrl-click toggles it in the view's own SET (SET-1)
    const pressed = regionPress(region, data, set.values);
    if ('note' in pressed) {
      announce(pressed.note);
      return;
    }
    const emission: ChartEmission = additive ? toggleInSetEmission(regionField, pressed.value, set) : clickEmission(regionField, pressed.value, set);
    onEmit?.(emission);
  };

  const legendW = 18;
  const legendX = (i: number): number => PAD.l + i * (legendW + 2);

  return (
    <><svg
      ref={svgRef}
      className={`vzf-chart vzf-map${props.className ? ' ' + props.className : ''}`}
      viewBox={`0 0 ${width} ${height}`}
      role="group"
      aria-label={title + noValueNote(noValue) + (undrawn ? ' — ' + undrawn : '')}
    >
      <g data-vzf-geography="">
      {visible.map(({ d, name, value, duplicate }) => {
        const { filled, fill, label } = regionAppearance(valueKind, valueLabel, max, value, duplicate);
        const isSel = inSet(name, drawnSet);
        const read = value !== undefined ? screenMark?.({
          inView: node => !node.closest('[data-vzf-geography][transform]'),
          address: [name], label: name, measure: value, outline: markOutline(isSel, set.exclude),
        }) : undefined;
        return observeRecord({ read, preview: props.recordRef?.(name), value, draw: ref =>
          <path key={name} ref={ref}
            className={`vzf-region${filled ? '' : ' vzf-region-empty'}${markClass(name, drawnSet)}`}
            d={d}
            fillRule="evenodd"
            fill={fill}
            role="button"
            tabIndex={0}
            aria-pressed={isSel && !set.exclude}
            aria-label={`${name} · ${label}${isSel && set.exclude ? ' — excluded' : ''}`}
            data-region={name}
            onClick={(e) => emit(name, e.shiftKey || e.metaKey || e.ctrlKey)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              emit(name, e.shiftKey || e.metaKey || e.ctrlKey);
            }}
          >
            <title>{`${name} · ${label}${filled ? ` · click to ${isSel ? 'clear' : 'select'}` : ' under the current selection'}`}</title>
          </path>
        }, name);
      })}
      {props.overlay}
      </g>
      {/* legend: the five ramp steps, bottom-left; the field label sits
          bottom-RIGHT (end-anchored) so the two never collide at narrow
          cockpit cell widths. When max is 0 the 0→max labels would read
          "0 to 0", so use a single value or an absence note. */}
      <g className="vzf-map-legend" aria-hidden="true">
        {Array.from({ length: measuredZero ? 1 : SEQ_RAMP_STEPS }, (_, i) => (
          <rect
            key={i}
            className="vzf-map-swatch"
            x={legendX(i)}
            y={height - PAD.b + 14}
            width={legendW}
            height={8}
            rx={2}
            fill={`var(--vzf-seq-${i + 1})`}
          />
        ))}
        {max > 0 ? (
          <>
            <text className="vzf-map-minmax" x={legendX(0)} y={height - PAD.b + 32}>
              0
            </text>
            <text className="vzf-map-minmax" x={legendX(SEQ_RAMP_STEPS) + 4} y={height - PAD.b + 22}>
              {amountText(max, valueLabel)}
            </text>
          </>
        ) : (
          <text className="vzf-map-note" x={legendX(0)} y={height - PAD.b + 32}>
            {measuredZero ? amountText(0, valueLabel) : ambiguous ? 'no unambiguous values' : valueKind === 'metric'
              ? 'no measurements' : `no ${valueLabel} under the current selection`}
          </text>
        )}
      </g>
      {/* a PLAIN field label — deliberately not .vzf-axis-label (that class is
          the interactive picker affordance; the map has no encoding picker,
          so it must not look like it does) */}
      <text className="vzf-map-field" x={width - PAD.r} y={height - 6} textAnchor="end" data-map-field={regionField} data-vzf="field-title" data-field={regionField} aria-hidden="true">
        {regionField}
      </text>
      {/* viewId anchors the a11y relationship between chart + emissions in tests */}
      <desc>{`view ${viewId}: click a region to filter ${regionField}; click it again to clear`}</desc>
      <MarginNotes groups={groups} x={PAD.l} y={PAD.t} />
    </svg>{report}</>
  );
}
