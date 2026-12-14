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
 * GESTURE: click a region → the R3 point emission `{ rawValue: regionName,
 * encoding: { kind: 'point', field: regionField } }` (the emission contract
 * carries kind+field only — a chart never builds clauses). The selected
 * region wears the selection stroke; clicking it AGAIN emits the CLEARED
 * point (`rawValue: undefined` — the "no filter" state of the three-way
 * point split in src/data/types.ts), releasing the filter. Regions are
 * keyboard-focusable; Enter/Space selects; aria labels carry name + value.
 */
import { placedRegion } from './positions/geography.js';
import { missingPosition } from './positions/missing.js';
import { noValueNote } from '../primitives/scales.js';
import { useMarkWarnings } from './frameWarnings/markWarnings.js';
import { MarginNotes } from './frameWarnings/MarginNotes.js';

import { useRef } from 'react';
import { observeRecord } from './recordRef.js';
import type { RecordRef } from '../compose/links/types.js';
import { useChartDescription } from '../chartContext/useChartDescription.js';
import type { ChartEmission } from 'vizfootprint/selection';
import type { RenderSelection } from '../contract/types.js';
import { clickEmission, toggleInSetEmission } from '../primitives/pointSelect.js';
import { inSet, markClass, selectedSet } from '../primitives/useSelection.js';
import { EMPTY_FILL, rampStep, SEQ_RAMP_STEPS } from '../primitives/scales.js';
import { boundsOf, drawnBox, ringsHold, topmostAt, usePlotLocator, type MarkAnswer } from './locate/index.js';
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
  readonly value: number;
}

export interface VizMapProps {
  /** The chart's accessible name — the prose plane's `altShort` lands here; absent = the chart names itself from its bindings. */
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
  /** The unit word for tooltips/legend (default `'rows'`). */
  readonly valueLabel?: string;
  /** The selected region (controlled). Omit it and the outline derives from `selection`'s own point clause (RP-1). */
  readonly selected?: string | null;
  /** The clause-addressable crossfilter selection (RP-1) — feeds the `selected` derivation. */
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

const PAD = { l: 12, r: 12, t: 12, b: 40 };
// The quantized sequential ramp is the shared primitives-tier helper now
// (`rampStep`/`SEQ_RAMP_STEPS` in ../primitives/scales.ts) — VizHeatmap rides
// the exact same magnitude scale, so the two never drift.
const RAMP_STEPS = SEQ_RAMP_STEPS;

interface Projector {
  (lonLat: readonly [number, number]): readonly [number, number];
}

/**
 * Fitted equirectangular: uniform scale of the collection's bbox into the
 * plot with cos(mid-latitude) x-compression, centered on both axes. With
 * `planar`, the bbox is fitted as-is: no compression, y already downward.
 */
function fitProjection(geo: GeoFeatureCollection, plot: { x: number; y: number; w: number; h: number }, planar = false): Projector {
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const f of geo.features) {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const rings of polys) {
      for (const ring of rings) {
        for (const [lon, lat] of ring) {
          if (lon < minLon) minLon = lon;
          if (lon > maxLon) maxLon = lon;
          if (lat < minLat) minLat = lat;
          if (lat > maxLat) maxLat = lat;
        }
      }
    }
  }
  if (!Number.isFinite(minLon)) {
    // a collection with no coordinates — default the bbox to a unit box so the
    // projector below stays well-defined (nothing will ever ask it to project,
    // since no ring has points, but a real function beats a special case)
    minLon = 0;
    maxLon = 1;
    minLat = 0;
    maxLat = 1;
  }
  const kx = planar ? 1 : Math.cos(((minLat + maxLat) / 2) * (Math.PI / 180));
  const spanX = (maxLon - minLon) * kx || 1;
  const spanY = maxLat - minLat || 1;
  const scale = Math.min(plot.w / spanX, plot.h / spanY);
  const offX = plot.x + (plot.w - spanX * scale) / 2;
  const offY = plot.y + (plot.h - spanY * scale) / 2;
  if (planar) return ([x, y]) => [offX + (x - minLon) * scale, offY + (y - minLat) * scale];
  return ([lon, lat]) => [offX + (lon - minLon) * kx * scale, offY + (maxLat - lat) * scale];
}

/** A feature's rings as drawn: every position projected and rounded to the hundredth the path is written with. The one owner, read by the path and the locate port alike. */
function drawnRings(f: GeoFeature, project: Projector): (readonly (readonly [number, number])[])[] {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  return polys.flatMap((rings) => rings.map((ring) => ring.map((c) => project(c).map((n) => Math.round(n * 100) / 100) as unknown as readonly [number, number])));
}

/** One SVG path string per feature (rings joined; holes render via evenodd). */
function featurePath(f: GeoFeature, project: Projector): string {
  const parts: string[] = [];
  for (const ring of drawnRings(f, project)) {
    /* v8 ignore next -- a zero-point ring is representable but not constructible from real
       GeoJSON (a ring is a closed line of ≥4 positions); guarded so a malformed feature
       degrades to an empty subpath instead of "M Z" garbage */
    if (ring.length === 0) continue;
    parts.push(`M${ring.map((p) => p.join(',')).join(' L')} Z`);
  }
  return parts.join(' ');
}

export function VizMap(props: VizMapProps): JSX.Element {
  const {
    viewId = 'map',
    geo: shapes,
    regionField,
    nameProperty = 'name',
    data,
    valueLabel = 'rows',
    selection,
    onEmit,
    width = 420,
    height = 340,
  } = props;

  // explicit `selected` wins; otherwise the outline derives from the fold's own point OR match clause (SET-1)
  const set = selectedSet(props.selected, selection);

  const regions = shapes.features.flatMap((feature, index) => placedRegion(feature)
    ? [{ feature, name: String(feature.properties?.[nameProperty] ?? `region ${index + 1}`) }]
    : []);
  const geo = { ...shapes, features: regions.map(region => region.feature) };
  const measured = data.filter((d) => !missingPosition(d.region) && Number.isFinite(d.value));
  const omitted = shapes.features.length - geo.features.length + data.length - measured.length;
  const { noValue, groups, report } = useMarkWarnings([], { noValue: omitted });
  const values = new Map(measured.map((d) => [d.region, d.value]));
  const max = Math.max(0, ...measured.map((d) => d.value));
  const title = props.ariaLabel ?? `${valueLabel} by ${regionField}`;
  // A neutral region still has a path. Only a positive legend has a numeric range.
  useChartDescription(() => ({
    viewId, kind: 'map', title,
    channels: {
      region: { field: regionField },
      color: { label: valueLabel, scale: 'quantized', domain: max > 0 ? [0, max] : undefined },
    },
    marks: regions.length, omitted, selection, outline: set,
    actions: onEmit && regions.length ? ['select'] : [],
    details: { coordinates: props.coordinates ?? 'lonlat', missingGeometry: shapes.features.length - regions.length },
  }));
  const project = fitProjection(geo, { x: PAD.l, y: PAD.t, w: width - PAD.l - PAD.r, h: height - PAD.t - PAD.b }, props.coordinates === 'planar');

  // WHERE IS IT ON SCREEN (`./locate`): a region by its name, read only when the host asks. Its box is the box
  // round its drawn path (D3's `path.bounds`), answered only where a press in that box's middle lands on the
  // region itself (`onTop`): on a crescent, an archipelago or a region with a lake at its middle the press would
  // land on the sea or on a neighbour, so that region is not answered. A map draws no axis: a value has no place here.
  const svgRef = useRef<SVGSVGElement | null>(null);
  const screenMark = useMarkScreen(props.screen, svgRef, ['map', viewId, regionField, valueLabel], data.length,
    shapes.features.length > MAX_SCREEN_ROWS ? 'context_too_large' : values.size !== measured.length ? 'ambiguous' : undefined);
  const regionBox = (name: string): MarkAnswer => {
    const named = regions.flatMap(region => (region.name === name ? [drawnRings(region.feature, project)] : []));
    if (named.length === 0) return { missing: 'no-mark' };
    // bounded by a loop, never a spread: a region may hold any number of points
    const box = boundsOf(named.flat(2));
    return box === undefined ? { missing: 'not-drawn' } : drawnBox(box);
  };
  usePlotLocator(props.locate, svgRef, () => ({
    plot: { left: PAD.l, right: width - PAD.r, top: PAD.t, bottom: height - PAD.b },
    categoryField: regionField,
    mark: (mark) => (mark.by === 'category' ? regionBox(mark.category) : { missing: 'not-answered' }),
    // the region drawn on top at the point (the last path whose fill holds it) is the one a press there acts on
    onTop: (mark, at) => {
      const on = topmostAt(geo.features, at, (f, p) => ringsHold(drawnRings(f, project), p));
      return on >= 0 && regions[on]!.name === (mark as { readonly category: string }).category;
    },
  }));

  const emit = (region: string, additive: boolean): void => {
    // plain click: the selected region again CLEARS the point (rawValue undefined —
    // src/data's three-way split; null would mean "match SQL NULL"), another
    // region selects it; shift/⌘/ctrl-click toggles it in the view's own SET (SET-1)
    const emission: ChartEmission = additive ? toggleInSetEmission(regionField, region, set) : clickEmission(regionField, region, set);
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
      aria-label={title + noValueNote(noValue)}
    >
      {regions.map(({ feature: f, name }) => {
        const value = values.get(name);
        const hasData = value !== undefined && value > 0 && max > 0;
        const isSel = inSet(name, set);
        const read = value !== undefined && value >= 0 ? screenMark?.({
          address: [name], label: name, measure: value, outline: markOutline(isSel, set.exclude),
        }) : undefined;
        return observeRecord({ read, preview: props.recordRef?.(name), value, draw: ref =>
          <path key={name} ref={ref}
            className={`vzf-region${hasData ? '' : ' vzf-region-empty'}${markClass(name, set)}`}
            d={featurePath(f, project)}
            fillRule="evenodd"
            fill={hasData ? `var(--vzf-seq-${rampStep(value, max)})` : EMPTY_FILL}
            role="button"
            tabIndex={0}
            aria-pressed={isSel && !set.exclude}
            aria-label={`${hasData ? `${name} · ${value} ${valueLabel}` : `${name} · no ${valueLabel}`}${isSel && set.exclude ? ' — excluded' : ''}`}
            data-region={name}
            onClick={(e) => emit(name, e.shiftKey || e.metaKey || e.ctrlKey)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              emit(name, e.shiftKey || e.metaKey || e.ctrlKey);
            }}
          >
            <title>
              {hasData
                ? `${name} · ${value} ${valueLabel} · click to ${isSel ? 'clear' : 'select'}`
                : `${name} · no ${valueLabel} under the current selection`}
            </title>
          </path>
        }, name);
      })}
      {/* legend: the five ramp steps, bottom-left; the field label sits
          bottom-RIGHT (end-anchored) so the two never collide at narrow
          cockpit cell widths. When max is 0 the 0→max labels would read
          "0 to 0", so the honest absence line replaces them. */}
      <g className="vzf-map-legend" aria-hidden="true">
        {Array.from({ length: RAMP_STEPS }, (_, i) => (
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
            <text className="vzf-map-minmax" x={legendX(RAMP_STEPS) + 4} y={height - PAD.b + 22}>
              {max} {valueLabel}
            </text>
          </>
        ) : (
          <text className="vzf-map-note" x={legendX(0)} y={height - PAD.b + 32}>
            no {valueLabel} under the current selection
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
