/** Only intentions cross the model boundary. The host provides every field and rule. */
export const intentMeanings = {
  compare: 'Compare or rank categories by one measurement, including the highest or lowest.',
  grouped: 'Compare categories within groups.',
  trend: 'Follow one measurement over time.',
  distribution: 'See the spread or frequency of observed values.',
  relationship: 'Look at how two numeric measurements vary together.',
  matrix: 'Compare a measured value across pairs of categories.',
  correlation: 'Display computed correlations between measurements.',
  geography: 'Locate matched regions on a map.',
} as const;

export type ChartIntent = keyof typeof intentMeanings;

/** Provider-neutral tool schema for classification. It cannot read or change a dashboard. */
export function chartIntentTool(allowed: readonly ChartIntent[]) {
  const intents = [...new Set(allowed)];
  if (!intents.length || !intents.every(key => typeof key === 'string' && Object.hasOwn(intentMeanings, key))) {
    throw new RangeError('Select at least one supported chart intent.');
  }
  return {
    name: 'chart_intent',
    description: [
      'Identify the analytical goal of the request. Use the previous goal only for a clear follow-up.',
      ...intents.map(key => key + ' — ' + intentMeanings[key]),
      'Choose unsupported when the request is unclear or cannot be answered with the offered data and goals.',
    ].join('\n'),
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['intent'],
      properties: { intent: { type: 'string', enum: [...intents, 'unsupported'] } },
    },
  };
}
