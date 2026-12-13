import { OPS_VERSION } from '../../derive/types.js';
import { profileData } from '../profile/run.js';
import type { ProfileProvider, ProfileStatistic } from '../profile/types.js';
import { invalid, normalizeSchema } from '../profile/validate.js';
import type { MeasureAdapter, MeasureQuery } from './types.js';
import { sameMeasureQuery, validateMeasureQuery, validateReading } from './validate.js';

/** Use a bounded source already scoped by the host. Validate its declared meaning before scanning. */
export function profileMeasureAdapter(provider: ProfileProvider, scope: MeasureQuery): MeasureAdapter {
  const query = validateMeasureQuery(scope);
  const { source, selectionRef, field, statistic } = query;
  const op = statistic === 'value' ? 'min' : statistic;
  // Check the bounds even for a minimum, and check the total before dividing.
  const checks = new Set<ProfileStatistic>([op, 'min', 'max']);
  if (op === 'mean') checks.add('sum');
  const statistics = [...checks];
  const scoped: ProfileProvider = {
    async describe(ref, signal) {
      const schema = normalizeSchema(await provider.describe(ref, signal));
      if (schema.grain !== query.grain || schema.columns.find(column => column.name === field)?.unit !== query.unit) {
        invalid('Measure differs from the profile schema');
      }
      return schema;
    },
    scan: (ref, columns, signal) => provider.scan(ref, columns, signal),
  };
  return {
    async calculate(request, signal) {
      if (!sameMeasureQuery(query, validateMeasureQuery(request))) invalid('Profile is bound to a different snapshot or scope');
      const result = await profileData(scoped, {
        kind: 'profile', version: 1, ops: OPS_VERSION, source, selectionRef, fields: [{ field, statistics }],
      }, { operationId: 'measure', resultRef: 'measure-result', signal });
      const measured = result.fields[0]!;
      for (const value of Object.values(measured.statistics!)) {
        if (value !== null && Math.abs(value) > Number.MAX_SAFE_INTEGER) invalid('Measurement exceeds the safe numeric range');
      }
      if (measured.statistics!.mean === 0 && measured.statistics!.sum !== 0) invalid('Mean underflow');
      return validateReading({
        query, rows: result.population.selected, known: measured.known,
        value: measured.statistics![op] as number | null,
      }, query);
    },
  };
}
