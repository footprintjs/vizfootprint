import { quote } from 'vizfootprint/def';
import type { DispatchAction } from 'vizfootprint/session';
import type { ViewOnScreen } from '../placementOf.js';
import { plainName } from '../recordWords.js';
import type { Placement } from '../types.js';

type Change = Extract<DispatchAction, { verb: 'reencode' }>;
type Sort = Extract<DispatchAction, { verb: 'navigate' }>;
type Css = (name: string) => string;

/** A control belongs to the exact view or layer. A selector list must scope every member. */
function control(view: ViewOnScreen, hook: string, name: string, words: string, only: { readonly enabled?: true } = {}): Placement {
  return { target: { on: 'element', selector: `:is(${view.element}) ${hook}`, name, ...only }, gesture: 'press', words };
}

export function changePlace(act: Change, view: ViewOnScreen, css: Css): Placement | undefined {
  const entries = 'bindings' in act ? Object.entries(act.bindings) : [[act.channel, act.field] as const];
  if (entries.length !== 1) return undefined;
  const [channel, field] = entries[0]!;
  if (!view.fieldControls?.includes(channel) || channel.includes('\0')) return undefined;
  const axis = `the ${plainName(channel)} axis`;
  // a chart's own title says it is a button; a host's control may simply be one; one that is off can be pressed by nobody
  return control(view, `:is(button, [role="button"])[data-axis-channel=${css(channel)}]`, `the title of ${axis}`, `Change ${axis} to ${quote(field)}.`, { enabled: true });
}

const DIRECTIONS: Readonly<Record<string, string>> = { asc: 'ascending', desc: 'descending' };

/**
 * `placementOf` is public, so the act may not have been prepared: a sort that is not one `{ field, dir }` with a
 * known direction has no place (never a throw, and never a direction it does not say).
 */
export function sortPlace(sort: Sort['sort'] | null, view: ViewOnScreen, css: Css): Placement | undefined {
  if (!Array.isArray(sort) || sort.length !== 1) return undefined;
  const entry: unknown = sort[0];
  if (typeof entry !== 'object' || entry === null) return undefined;
  const { field, dir } = entry as { field?: unknown; dir?: unknown };
  if (typeof field !== 'string' || typeof dir !== 'string' || !Object.hasOwn(DIRECTIONS, dir)) return undefined;
  if (!view.sortableHeaders?.includes(field) || field.includes('\0')) return undefined;
  const header = `[data-vzf="column-header"][data-field=${css(field)}]`;
  const direction = DIRECTIONS[dir]!;
  return control(view, `:is(${header}[tabindex], ${header} > button.vzf-sheet-sort)`,
    `the column header of ${quote(field)} for ${direction} order`, `Sort by ${quote(field)}, ${direction}.`);
}
