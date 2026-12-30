import type { Actor, Cause } from '../../cause/index.js';
import { DISPATCH_VERBS } from '../../def/index.js';
import type { CellValues, DispatchAction, FilterRange, SortAsk, WalkAsk, WindowAsk } from '../../session/index.js';
import { signatureIssue } from './signature.js';
import { cellValuesIssue, filterRangeIssue, isScalarValue, isValidCellFields, walkPayloadError } from './shapes.js';

/** What a `filter.range` is, said to a model whose range was refused: the rule, with one example of each form. */
export const FILTER_RANGE_RULE =
  'filter.range must be [lo, hi] — both numbers, both ISO date strings ("YYYY-MM-DD"), or one bound ' +
  'null for an open-ended range (e.g. [150, null] means "150 or more"); write a bound as {"exclusive": v} ' +
  'to leave v itself out (e.g. [{"exclusive": 150}, null] means "more than 150") — or null to clear';

/** What a cell's `values` are, said to a model whose values were refused: the same range rule, per side. */
export const CELL_VALUES_RULE =
  'cell select requires values: the two sides matching fields — each a plain value or a [lo, hi] ' +
  'interval (one bound may be null, never both; a bound may be {"exclusive": v} to leave v out) — or values: null to clear the cell';

/**
 * A refusal says what is wrong FIRST — the words a model must read first — then
 * the rule it broke. Every refusal of a range or a cell side is built here.
 */
function refused(what: string, fault: string, rule: string): { error: string } {
  return { error: `${what} refused — ${fault}. ${rule}` };
}

/** The words a call gives for its act: its `intent` when that is a text; anything else is no words at all. The shared rule every tool reads `intent` by. */
export function statedIntent(args: Record<string, unknown>): string | undefined {
  return typeof args['intent'] === 'string' ? args['intent'] : undefined;
}

export function actionBuilder(source: Actor, directedWalks = false) {
  /** Build the two-slot cause from the port's principal + an inert intent (Q8: intent is data). */
  function causeFor(args: Record<string, unknown>): Cause {
    const intent = statedIntent(args);
    return { requestedBy: source, computedBy: source, ...(intent !== undefined ? { intent } : {}) };
  }

  function buildAction(args: Record<string, unknown>): DispatchAction | { error: string } {
    const verb = args['verb'];
    if (typeof verb !== 'string' || !(DISPATCH_VERBS as readonly string[]).includes(verb)) {
      return { error: `verb must be one of ${DISPATCH_VERBS.join('|')}` };
    }
    const cause = causeFor(args);
    switch (verb) {
      case 'select': {
        if (typeof args['viewId'] !== 'string') return { error: 'select requires a string viewId' };
        // D30: the CELL form — fields+values selects on two fields in one
        // gesture, landing ONE compound commit (never two linked ones).
        if (args['fields'] !== undefined) {
          if (!isValidCellFields(args['fields'])) {
            return { error: 'cell select requires fields: exactly two column names, x side then y side, e.g. ["price", "category"]' };
          }
          const values = args['values'];
          const fault = values === null ? null : cellValuesIssue(values);
          if (fault !== null) return refused('cell select', fault, CELL_VALUES_RULE);
          return {
            verb: 'select',
            viewId: args['viewId'],
            fields: args['fields'],
            values: values === null ? null : ([(values as unknown[])[0], (values as unknown[])[1]] as CellValues),
            cause,
          };
        }
        if (typeof args['field'] !== 'string') {
          return { error: 'select requires string viewId and field' };
        }
        // packet 5: the NEIGHBOURHOOD form — field (an endpoint) + seed (a node).
        // Read before the match form: `seed` is the one key no other select carries.
        if (args['seed'] !== undefined) {
          const seed = args['seed'];
          if (seed !== null && !isScalarValue(seed)) {
            return { error: 'a neighbourhood select requires seed: one plain value naming the node to walk from (a string, number or boolean) — or seed: null to clear it' };
          }
          // R6: the WALK rides beside the seed, in the session's own words. SHAPE is judged here
          // (a payload that is not a walk question never reaches the session); the LEGALITY
          // laws — hops is ego-only, 1 or 2; `to` belongs to a path and only to a path — belong to
          // the session's one owner of them (`walkRefusal`), which a saved picture's re-ask meets too.
          const walkShape = walkPayloadError(args['walk'], directedWalks);
          if (walkShape !== null) return { error: walkShape };
          const walk = args['walk'] as WalkAsk | undefined;
          return { verb: 'select', viewId: args['viewId'], field: args['field'], seed, ...(walk === undefined ? {} : { walk }), cause };
        }
        // SET-1: the MATCH form — field + values (many), optional exclude.
        if (args['values'] !== undefined) {
          const values = args['values'];
          if (values !== null && (!Array.isArray(values) || !values.every(isScalarValue))) {
            return { error: 'a multi-value select requires values: an array of plain values (strings, numbers, booleans, null) on field — or values: null to clear' };
          }
          const exclude = args['exclude'];
          if (exclude !== undefined && typeof exclude !== 'boolean') return { error: 'exclude must be true or false' };
          return { verb: 'select', viewId: args['viewId'], field: args['field'], values, ...(exclude === undefined ? {} : { exclude }), cause };
        }
        return { verb: 'select', viewId: args['viewId'], field: args['field'], value: args['value'], cause };
      }
      case 'filter': {
        if (typeof args['viewId'] !== 'string' || typeof args['field'] !== 'string') {
          return { error: 'filter requires string viewId and field' };
        }
        const range = args['range'];
        const issue = range === null ? null : filterRangeIssue(range);
        if (issue !== null) return refused('filter.range', issue, FILTER_RANGE_RULE);
        return {
          verb: 'filter',
          viewId: args['viewId'],
          field: args['field'],
          range: range === null ? null : ([(range as unknown[])[0], (range as unknown[])[1]] as FilterRange),
          cause,
        };
      }
      case 'annotate':
        if (typeof args['target'] !== 'string' || typeof args['note'] !== 'string') {
          return { error: 'annotate requires string target and note' };
        }
        return { verb: 'annotate', target: args['target'], note: args['note'], cause };
      case 'navigate': {
        if (typeof args['viewId'] !== 'string') return { error: 'navigate requires a string viewId' };
        // field/value are OPTIONAL on the wire (a declared-view pan/zoom sends
        // neither) and DispatchAction types them `string | undefined` — a
        // wrong-typed value (e.g. a number) narrows to undefined here rather
        // than being forwarded, which the session's own doLayoutNote guard
        // then reports identically to an omitted value (typeof check, same
        // message) — no guard logic is duplicated here, just type narrowing.
        const field = typeof args['field'] === 'string' ? args['field'] : undefined;
        const value = typeof args['value'] === 'string' ? args['value'] : undefined;
        // a view's window rides as sent: its shape and its bounds are the session's door to judge (`session/windowAsk.ts`)
        const window = args['window'] as WindowAsk | undefined;
        // a view's sort rides as sent too: the session's door reads it once and judges it (`session/sortAsk.ts`)
        const sort = args['sort'] as SortAsk | undefined;
        return {
          verb: 'navigate',
          viewId: args['viewId'],
          ...(field !== undefined ? { field } : {}),
          ...(value !== undefined ? { value } : {}),
          ...(window !== undefined ? { window } : {}),
          ...(sort !== undefined ? { sort } : {}),
          cause,
        };
      }
      case 'analyze':
        if (typeof args['analysisId'] !== 'string') return { error: 'analyze requires a string analysisId' };
        return { verb: 'analyze', analysisId: args['analysisId'], cause };
      case 'fork':
        if (typeof args['fromCommitId'] !== 'string') return { error: 'fork requires a string fromCommitId' };
        return { verb: 'fork', fromCommitId: args['fromCommitId'], cause };
      case 'bookmark':
        if (typeof args['label'] !== 'string') return { error: 'bookmark requires a string label' };
        return { verb: 'bookmark', label: args['label'], cause };
      case 'reencode': {
        if (typeof args['viewId'] !== 'string') return { error: 'reencode requires a string viewId' };
        const set = args['bindings'];
        if (set !== undefined) {
          if (typeof set !== 'object' || set === null || Array.isArray(set) || Object.values(set).some((f) => typeof f !== 'string')) {
            return { error: 'reencode bindings must be an object mapping channel -> column name' };
          }
          return { verb: 'reencode', viewId: args['viewId'], bindings: set as Record<string, string>, cause };
        }
        if (typeof args['channel'] !== 'string' || typeof args['field'] !== 'string') {
          return { error: 'reencode requires string viewId, channel, and field — or bindings for several channels at once' };
        }
        return { verb: 'reencode', viewId: args['viewId'], channel: args['channel'], field: args['field'], cause };
      }
      case 'describe': {
        if (typeof args['viewId'] !== 'string' || typeof args['slot'] !== 'string') return { error: 'describe requires a string viewId and slot' };
        const record = args['record'];
        if (record !== undefined && record !== null && (typeof record !== 'object' || Array.isArray(record))) return { error: 'describe.record must be an object, or null to go back to the def\'s words' };
        const unsigned = signatureIssue(source, record as Record<string, unknown> | null | undefined);
        if (unsigned !== undefined) return { error: unsigned };
        return { verb: 'describe', viewId: args['viewId'], slot: args['slot'] as 'title', record: (record ?? null) as null, ...(args['proposal'] === true ? { proposal: true } : {}), cause };
      }
      case 'link': {
        const { source, kind, target, response, mapping, channels, onClear, fold } = args;
        if (typeof source !== 'string' || typeof target !== 'string' || !['point', 'interval', 'cell', 'match', 'encoding'].includes(kind as string)) {
          return { error: 'link requires string source and target view ids and kind: point | interval | cell | match | encoding' };
        }
        const allowed = kind === 'encoding' ? ['follow', 'none'] : ['filter', 'highlight', 'navigate', 'mirror', 'none'];
        if (response !== null && !allowed.includes(response as string)) {
          return { error: `link.response must be ${allowed.join(' | ')}, or null to fall back to the def\'s rule` };
        }
        if (channels !== undefined && (!Array.isArray(channels) || !channels.every((c) => typeof c === 'object' && c !== null && typeof (c as { from?: unknown }).from === 'string' && typeof (c as { to?: unknown }).to === 'string'))) {
          return { error: 'link.channels, if given, must be an array of { from, to } channel names' };
        }
        if (mapping !== undefined && (!Array.isArray(mapping) || !mapping.every((m) => typeof m === 'object' && m !== null && typeof (m as { from?: unknown }).from === 'string' && typeof (m as { to?: unknown }).to === 'string'))) {
          return { error: 'link.mapping, if given, must be an array of { from, to } field names' };
        }
        if (onClear !== undefined && !['leave', 'showAll', 'excludeAll'].includes(onClear as string)) {
          return { error: 'link.onClear, if given, must be leave | showAll | excludeAll' };
        }
        if (fold !== undefined && (typeof fold !== 'string' || fold.length === 0)) {
          return { error: 'link.fold, if given, must be a non-empty sentence: how the emission folds down to the target\'s rows' };
        }
        return {
          verb: 'link',
          source,
          kind: kind as 'point' | 'interval' | 'cell' | 'match' | 'encoding',
          target,
          response: response as 'filter' | 'highlight' | 'navigate' | 'mirror' | 'none' | 'follow' | null,
          ...(channels !== undefined ? { channels: channels as { from: string; to: string }[] } : {}),
          ...(mapping !== undefined ? { mapping: mapping as readonly { from: string; to: string }[] } : {}),
          ...(onClear !== undefined ? { onClear: onClear as 'leave' | 'showAll' | 'excludeAll' } : {}),
          ...(fold !== undefined ? { fold: fold as string } : {}),
          cause,
        };
      }
      /* v8 ignore next 2 -- defensive exhaustiveness fallback: `verb` was already checked against
         (DISPATCH_VERBS as readonly string[]).includes(verb) above, and the switch enumerates all
         8 DISPATCH_VERBS members as cases, so `verb` can never reach `default` through any public
         call path (vizAsTools.call / mcpServer's tools/call route only ever construct `args` from
         JSON-typed tool arguments, never bypass buildAction). Kept as a type-narrowing belt, not a
         reachable branch. */
      default:
        return { error: `unhandled verb "${verb}"` };
    }
  }
  return buildAction;
}
