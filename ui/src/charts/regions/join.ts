import { placedRegion } from '../positions/geography.js';
import { missingPosition } from '../positions/missing.js';
import type { GeoFeature, RegionDatum } from '../VizMap.js';
import { numberText } from '../../primitives/amount.js';

interface Region {
  readonly feature: GeoFeature;
  readonly name: string;
  value?: number;
  duplicate?: true;
}

/** Empty geometry retains a locator address but cannot supply a visible measurement. */
function hasBoundary({ geometry }: GeoFeature): boolean {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polygons.some(rings => rings.some(ring => ring.length > 0));
}

/**
 * Join by the same name used for selection. A MultiPolygon has one key.
 * Repeating a feature key is ambiguous, as is repeating a measurement.
 * Keep geometry order and original ordinal names even after omissions.
 */
export function joinRegions(features: readonly GeoFeature[], nameProperty: string, data: readonly RegionDatum[]) {
  const byName = new Map<string, Region>();
  const repeated = new Set<string>();
  features.forEach((feature, index) => {
    if (!placedRegion(feature)) return;
    const name = String(feature.properties?.[nameProperty] ?? `region ${index + 1}`);
    if (missingPosition(name)) return;
    if (byName.has(name)) repeated.add(name);
    else byName.set(name, { feature, name });
  });
  for (const name of repeated) byName.delete(name);

  const seen = new Set<string>();
  let unmatched = 0;
  let duplicates = 0;
  for (const { region, value } of data) {
    if (missingPosition(region)) continue;
    const target = byName.get(region);
    if (!target || !hasBoundary(target.feature)) {
      unmatched++;
      continue;
    }
    if (target.duplicate) {
      duplicates++;
    } else if (seen.has(region)) {
      delete target.value;
      target.duplicate = true;
      duplicates += 2;
    } else {
      seen.add(region);
      if (Number.isFinite(value) && value >= 0) target.value = value;
    }
  }

  const regions = [...byName.values()];
  let max = 0;
  let measured = 0;
  for (const { value } of regions) {
    if (value === undefined) continue;
    measured++;
    if (value > max) max = value;
  }
  const missingGeometry = features.length - regions.length;
  const omitted = missingGeometry + data.length - measured;
  const ambiguous = repeated.size > 0 || duplicates > 0;
  const note = ambiguous ? `${numberText(omitted)} omitted · duplicate region keys`
    : unmatched ? `${numberText(omitted)} omitted · ${numberText(unmatched)} unmatched` : '';
  return { regions, measured, max, missingGeometry, omitted, unmatched, duplicates, ambiguous, note };
}
