// @example Hold a claim against a statistic, with a rule of the app's own.
import { createArrayProfileProvider, profileData, profileStatisticAssertion } from 'vizfootprint/data';

// Synthetic records. This example uses no model, server, file or browser API.
const schema = {
  source: { id: 'example:requests', version: 'snapshot-1' },
  table: 'requests', grain: 'one completed request',
  columns: [{ name: 'duration', type: 'number', role: 'measure', unit: 'ms', meaning: 'Completed duration' }],
};
const plan = {
  kind: 'profile', version: 1, ops: 1, source: schema.source,
  selectionRef: 'all-requests', fields: [{ field: 'duration', statistics: ['mean'] }],
};
const result = await profileData(createArrayProfileProvider(schema, [
  { duration: 0 }, { duration: null }, { duration: 20 },
]), plan, { operationId: 'example:profile', resultRef: 'example:result' });
const options = { field: 'duration', statistic: 'mean', scope: 'example:investigation', epoch: 1, stratum: 'asserted' };
const observation = profileStatisticAssertion(result, options);

// What contradicts what is the app's rule. This is the smallest one: two current claims
// about one thing that differ. A claim whose value is unknown takes no part.
const known = ({ value }) => value?.kind !== 'unknown';
const about = ({ subject, predicate, epoch }) => JSON.stringify([subject.kind, subject.id, predicate, epoch]);
const contradicts = (a, b) => [a, b].every((claim) => claim.stratum === 'asserted' && known(claim))
  && about(a) === about(b) && a.value !== b.value;

// A claim explicitly about this exact referenced measure. Its units are supplied
// by the evidence renderer, not silently borrowed for a free-text claim.
const claim = { ...observation, value: 20, provenance: 'example:explicit-claim-about-this-measure' };
const unknownResult = await profileData(createArrayProfileProvider(schema, [{ duration: null }]),
  plan, { operationId: 'example:empty-profile', resultRef: 'example:empty-result' });
const unknown = profileStatisticAssertion(unknownResult, options);

const summary = {
  observedValue: observation.value,
  claimContradicted: contradicts(observation, claim),
  unknownContradicted: contradicts(unknown, { ...unknown, value: 99 }),
};
if (summary.observedValue !== 10 || !summary.claimContradicted || summary.unknownContradicted) {
  throw new Error('Profile assertion example failed');
}
console.log(JSON.stringify(summary));
// No contradiction is not verification: unknown, quoted or differently scoped values
// are not contradictory. The host still owns coverage, freshness and delivery.
