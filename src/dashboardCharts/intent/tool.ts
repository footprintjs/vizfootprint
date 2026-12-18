import { chartRules, type ChartIntent } from './rules.js';
export type { ChartIntent } from './rules.js';

/** Provider-neutral classifier. The host checks its reply against this exact menu. */
export function chartIntentTool(allowed: readonly ChartIntent[]) {
  const intents = Array.isArray(allowed) ? [...new Set<ChartIntent>(allowed)] : [];
  if (!intents.length || !intents.every(key => typeof key === 'string' && Object.hasOwn(chartRules, key))) {
    throw new RangeError('Select at least one supported chart intent.');
  }
  return {
    name: 'chart_intent',
    description: [
      'Identify the analytical goal of the request. Use the previous goal only for a clear follow-up.',
      ...intents.map(key => key + ' — ' + chartRules[key].meaning),
      'Choose unsupported when the request is unclear or cannot be answered with the offered data and goals.',
    ].join('\n'),
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['intent'],
      properties: { intent: { type: 'string', enum: [...intents, 'unsupported'] } },
    },
    read(reply: unknown): ChartIntent | 'unsupported' | undefined {
      if (!reply || typeof reply !== 'object' || Array.isArray(reply) || Reflect.ownKeys(reply).length !== 1) return;
      const goal = Object.getOwnPropertyDescriptor(reply, 'intent')?.value;
      if (goal === 'unsupported' || intents.includes(goal)) return goal;
    },
  };
}
