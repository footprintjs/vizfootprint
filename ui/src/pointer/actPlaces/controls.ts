import { quote } from 'vizfootprint/def';
import type { DispatchAction } from 'vizfootprint/session';
import type { ViewOnScreen } from '../placementOf.js';
import type { Placement } from '../types.js';

type Change = Extract<DispatchAction, { verb: 'reencode' }>;
type Sort = Extract<DispatchAction, { verb: 'navigate' }>;
type Css = (name: string) => string;

/** A control belongs to the exact view or layer. A selector list must scope every member. */
function control(view: ViewOnScreen, hook: string, name: string, words: string): Placement {
  return { target: { on: 'element', selector: `:is(${view.element}) ${hook}`, name }, gesture: 'press', words };
}

export function changePlace(act: Change, view: ViewOnScreen, css: Css): Placement | undefined {
  const entries = 'bindings' in act ? Object.entries(act.bindings) : [[act.channel, act.field] as const];
  if (entries.length !== 1) return undefined;
  const [channel, field] = entries[0]!;
  if (!view.fieldControls?.includes(channel) || channel.includes('\0')) return undefined;
  return control(view, `[role="button"][data-axis-channel=${css(channel)}]`, `the ${quote(channel)} field control for ${quote(field)}`, `Change ${quote(channel)} to ${quote(field)}.`);
}

export function sortPlace(sort: NonNullable<Sort['sort']>, view: ViewOnScreen, css: Css): Placement | undefined {
  if (sort.length !== 1) return undefined;
  const { field, dir } = sort[0]!;
  if (!view.sortableHeaders?.includes(field) || field.includes('\0')) return undefined;
  const header = `[data-vzf="column-header"][data-field=${css(field)}]`;
  const direction = dir === 'asc' ? 'ascending' : 'descending';
  return control(view, `:is(${header}[tabindex], ${header} > button.vzf-sheet-sort)`,
    `the column header of ${quote(field)} for ${direction} order`, `Sort by ${quote(field)}, ${direction}.`);
}
