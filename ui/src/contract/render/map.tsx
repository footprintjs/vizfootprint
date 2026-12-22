import { mountContexts, storeFor } from '../../chartContext/store.js';
import type { Renderer } from '../types.js';
import { boundField } from '../../charts/binding.js';
import { cellOf, keyCell, num } from '../rowValues.js';
import { missingPosition } from '../../charts/positions/missing.js';
import { VizMap, type GeoFeatureCollection, type VizMapProps } from '../../charts/VizMap.js';
import { reactRenderer } from './react.js';

// ── map ────────────────────────────────────────────────────────────────────────

export interface MapRendererOptions {
  /** The GeoJSON FeatureCollection the choropleth draws — geometry is host data, not chart data. */
  readonly geo: GeoFeatureCollection;
  readonly coordinates?: VizMapProps['coordinates'];
  readonly valueKind?: VizMapProps['valueKind'];
  readonly recordRef?: VizMapProps['recordRef'];
  readonly locate?: VizMapProps['locate'];
  /** Explicit local measurement grant. Withheld by a dashboard requesting descriptions only. */
  readonly screen?: VizMapProps['screen'];
  /** The feature property carrying the region name. Default `'name'`. */
  readonly nameProperty?: string;
  /** The row field carrying the HOST-aggregated per-region value. Default `'value'`. */
  readonly valueField?: string;
  /** The unit word for tooltips/legend. Default `'rows'`. */
  readonly valueLabel?: string;
}

/**
 * Point select on a region (click-again clears). Rows arrive host-AGGREGATED:
 * one row per region, its value on `valueField`. No re-encode affordance and
 * no pan/zoom — the capabilities say so honestly.
 */
export function mapRenderer(options: MapRendererOptions): Renderer {
  return reactRenderer({
    capabilities: {
      canBrush: false,
      canPointSelect: true,
      canHighlight: false,
      canReencode: false,
      canPanZoom: false,
      emissionKinds: ['point', 'match'], // SET-1: shift-click adds to the view's own set
    },
    render(state, handshake) {
      const context = mountContexts.get(handshake);
      const regionField = boundField(state.encodings, 'region', 'region');
      const valueField = options.valueField ?? 'value';
      const data = state.rows.map((r) => {
        const key = cellOf(r, regionField);
        return { region: missingPosition(key) ? '' : String(key), ...keyCell(key), value: num(cellOf(r, valueField)) };
      });
      return (
        <VizMap
          viewId={handshake.viewId}
          geo={options.geo}
          coordinates={options.coordinates}
          valueKind={options.valueKind}
          recordRef={options.recordRef}
          locate={options.locate}
          screen={context && storeFor(context).options.includeValues === false ? undefined : options.screen}
          regionField={regionField}
          nameProperty={options.nameProperty}
          data={data}
          valueLabel={options.valueLabel}
          selection={state.selection}
          width={state.size.width}
          height={state.size.height}
          onEmit={handshake.callbacks.emit}
        />
      );
    },
  });
}
