import { recommendChart } from '../dashboardCharts/intent/recommend.js';
import { contentName } from '../name/index.js';
import { address, check, read, ResultIssue, text } from './input.js';
import { goal, measurements } from './measurements.js';
import type { ConversationChartKind, ConversationRef, ConversationResult, ConversationView } from './types.js';

const kinds: readonly ConversationChartKind[] = ['line', 'bar', 'scatter', 'heatmap', 'histogram'];

function preference(value: unknown): ConversationChartKind | undefined {
  if (value === undefined) return undefined;
  check(kinds.includes(value as ConversationChartKind), 'Choose a supported chart type.');
  return value as ConversationChartKind;
}

/** Build the same projection at admission and on every authorized read. */
export function prepare(input: ConversationResult, ref: ConversationRef) {
  const intent = goal(read(input, 'intent'));
  const grain = read(input, 'grain');
  check(grain === 'observation' || grain === 'aggregate', 'Identify observations or aggregates.');
  check(intent !== 'distribution' || grain === 'observation',
    'A distribution needs individual observations. Summary statistics cannot recover them.');
  const title = text(read(input, 'title'));
  const xUnit = read(input, 'xUnit');
  check(xUnit === undefined || intent === 'relationship', 'A second unit is only valid for two measurements.');
  const meaning = {
    intent, grain, subject: text(read(input, 'subject')), scope: text(read(input, 'scope')),
    window: text(read(input, 'window')), statistic: text(read(input, 'statistic')),
    unit: text(read(input, 'unit')), ...(xUnit === undefined ? {} : { xUnit: text(xUnit) }),
  } as const;
  const prefer = preference(read(input, 'prefer'));
  const { rows, fields, columns, timeType, categoryTypes } =
    measurements(intent, read(input, 'fields'), read(input, 'rows'));
  // A scatter brush reports numbers. A date-string trend needs the line's date brush.
  const choice = recommendChart({ intent, columns, prefer, available: timeType === 'string' ? ['line'] : kinds });
  if (!choice.ok) throw new ResultIssue(choice.reason);
  const id = contentName('revision', {
    conversation: ref.conversation, resultId: ref.resultId, ...meaning, fields, timeType, categoryTypes,
  });
  const view: ConversationView = {
    ...ref, ...meaning, title, fields, rows, id,
    ...(prefer === undefined ? {} : { prefer }),
    chartKind: choice.chartKind as ConversationChartKind, channels: choice.channels,
  };
  const snapshot = contentName('data', view);
  return { view, panel: { ...ref, id, snapshot } };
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
