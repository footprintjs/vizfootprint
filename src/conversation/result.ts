import { recommendChart } from '../dashboardCharts/intent/recommend.js';
import { deepFreeze } from '../detach/deepFreeze.js';
import { identity, type ConversationIdentity } from './identity.js';
import { chartKinds as kinds } from './types.js';
import { address, check, read, ResultIssue, text } from './input.js';
import { goal, measurements } from './measurements.js';
import type { ConversationChartKind, ConversationRef, ConversationResult, ConversationView } from './types.js';

function preference(value: unknown): ConversationChartKind | undefined {
  if (value === undefined) return undefined;
  check(kinds.includes(value as ConversationChartKind), 'Choose a supported chart type.');
  return value as ConversationChartKind;
}

function project(input: ConversationResult, ref: ConversationRef, issue?: ConversationIdentity) {
  const intent = goal(read(input, 'intent'));
  const grain = read(input, 'grain');
  check(grain === 'observation' || grain === 'aggregate', 'Identify observations or aggregates.');
  check(intent !== 'distribution' || grain === 'observation',
    'A distribution needs individual observations. Summary statistics cannot recover them.');
  const statistic = text(read(input, 'statistic'));
  check(intent !== 'distribution' || statistic === 'Observed',
    'Use Observed for individual observations. A summary cannot be plotted as raw data.');
  const title = text(read(input, 'title'));
  const xUnit = read(input, 'xUnit');
  check(xUnit === undefined || intent === 'relationship', 'A second unit is only valid for two measurements.');
  check(intent !== 'relationship' || xUnit !== undefined, 'Supply the x-axis unit or declare it unitless.');
  const meaning = {
    intent, grain, subject: text(read(input, 'subject')), scope: text(read(input, 'scope')),
    window: text(read(input, 'window')), statistic,
    unit: text(read(input, 'unit')), ...(xUnit === undefined ? {} : { xUnit: text(xUnit) }),
  } as const;
  const prefer = preference(read(input, 'prefer'));
  const { rows, fields, columns, timeType, categoryTypes, bins } =
    measurements(intent, read(input, 'fields'), read(input, 'rows'));
  // A scatter brush reports numbers. A date-string trend needs the line's date brush.
  const choice = recommendChart({
    intent, columns, prefer, available: timeType === 'string' ? ['line'] : kinds,
    ...(intent === 'matrix' && { grain: { keys: fields.slice(0, -1), unit: meaning.unit } }),
  });
  if (!choice.ok) throw new ResultIssue(choice.reason);
  const id = identity('panel', {
    conversation: ref.conversation, resultId: ref.resultId, ...meaning, fields, timeType, categoryTypes,
  }, issue);
  const view: ConversationView = {
    ...ref, ...meaning, title, fields, rows, id,
    ...(bins && { bins }),
    ...(prefer === undefined ? {} : { prefer }),
    chartKind: choice.chartKind as ConversationChartKind, channels: choice.channels,
  };
  const snapshot = identity('snapshot', { ...ref, ...meaning, title, fields, rows }, issue);
  return { view, panel: { ...ref, id, snapshot } };
}

// Only library-owned, detached projections are reusable. The resolver
// must still grant the viewer access on every read, including gestures.
const projections = new WeakMap<ConversationResult, ReturnType<typeof project>>();

export function prepare(input: ConversationResult, ref: ConversationRef) {
  return projections.get(input) ?? project(input, ref);
}

/** Prepare once at admission. Store this immutable copy behind the host's access check. */
export function prepareConversationResult(input: ConversationResult, issue?: ConversationIdentity): ConversationResult {
  const prepared = deepFreeze(project(input, address(input), issue));
  projections.set(prepared.view, prepared);
  return prepared.view;
}

/** Explain an invalid measurement before dispatch. No read, authorization or state change. */
export function conversationResultIssue(result: ConversationResult): string | undefined {
  try {
    prepare(result, address(result));
    return undefined;
  } catch (error) {
    return error instanceof ResultIssue ? error.message : 'Could not verify this result.';
  }
}
