import type { ColumnFacet } from '../../data/types.js';
import type { FrameBinder } from './binders.js';
import type { MintedTable } from '../builtinAnalyses.js';
import { needsANumberRefusal, resolveFacet, type ColumnDecl } from '../../encoding/index.js';
import { NOTHING_MINTED } from './guards.js';
import { isObject } from '../record.js';

/**
 * THE COLUMN FACTS TWO LAYERS MUST AGREE ON TO SHARE A SCALE, as data — each
 * with the words it says when they disagree. A pixel means one thing per
 * frame: if x is a number on one layer and a date on another, one axis cannot
 * be read for both, and the picture is a lie however carefully it is drawn.
 *
 * Every fact is skipped where either side did not DECLARE it — the def door
 * refuses on evidence, never on ignorance (which is also why a unit mismatch
 * is refused only when both columns name a unit).
 */
const FRAME_FACTS: readonly { readonly of: (facet: ColumnFacet) => string | undefined; readonly say: (value: string) => string }[] = [
  { of: (facet) => (facet.type === 'unknown' ? undefined : facet.type), say: (value) => `a ${value}` },
  { of: (facet) => facet.role, say: (value) => `a ${value}` },
  { of: (facet) => facet.scale, say: (value) => value },
  { of: (facet) => facet.unit, say: (value) => `in "${value}"` },
];

/**
 * `zero` IS A STATEMENT ABOUT NUMBERS: whether the axis reaches zero. On a
 * column DECLARED as a category or a date there is no zero to reach, the fold
 * reads the key as nothing, and the declaration reached no picture with no
 * word. Refused in the sentence the logarithm and the bounds already use
 * (`needsANumberRefusal`, one owner). A column whose type is not declared is
 * not judged here: what it holds is the provider's to say, and the renderer's
 * second fence judges what the fold made of its cells for the keys it can see.
 */
export function judgeNumberColumns(setting: string, at: string, channel: string, binders: readonly FrameBinder[], data: unknown, minted: ReadonlyMap<string, MintedTable>, problems: string[], owner?: string): void {
  for (const binder of binders.filter((b) => b.channels.includes(channel) && (owner === undefined || owner === b.name))) {
    const field = binder.initial?.[channel];
    if (field === undefined) continue;
    const type = declaredFacet(data, binder.table, field, minted).type;
    if (type !== 'unknown' && type !== 'number') problems.push(`${at}.${needsANumberRefusal(setting, binder.subject, channel, field, `a ${type}`)}`);
  }
}

/** Law 10: a shared channel means ONE scale, so every layer binding it must bind a column that agrees on {@link FRAME_FACTS}. */
export function judgeSharedColumns(at: string, channel: string, binders: readonly FrameBinder[], data: unknown, minted: ReadonlyMap<string, MintedTable>, problems: string[]): void {
  const binding = binders.filter((binder) => binder.initial?.[channel] !== undefined);
  if (binding.length < 2) return; // one layer (or none) cannot disagree with anybody
  const first = binding[0]!;
  const reference = declaredFacet(data, first.table, first.initial![channel]!, minted);
  for (const binder of binding.slice(1)) {
    const facet = declaredFacet(data, binder.table, binder.initial![channel]!, minted);
    for (const fact of FRAME_FACTS) {
      const mine = fact.of(reference);
      const theirs = fact.of(facet);
      if (mine === undefined || theirs === undefined || mine === theirs) continue;
      problems.push(`${at}: ${binder.subject} shares ${channel} with ${first.subject} but ${channel} is ${fact.say(mine)} on "${first.name}" and ${fact.say(theirs)} on "${binder.name}"`);
    }
  }
}

/**
 * One column as the DEF ALONE knows it. A DECLARED table's types are the
 * provider's, so a column the def says nothing about answers `unknown` for
 * every fact and is therefore never held to one — `dashboard.lint()` judges it
 * with the data. The absence vocabulary is left out on purpose: an absence
 * column on a magnitude channel is already refused by the absence law, and
 * repeating it here would say the same thing twice in different words.
 *
 * A MINTED table is the one place the def knows more than the provider has
 * said: its columns and their types are its act's declaration
 * (`../builtinAnalyses.ts` · `mintedTables`), so a logarithm asked to place a
 * minted string is refused HERE rather than when the act runs. It carries no
 * `ColumnDecl` — no role, no scale, no unit — because there is none to carry,
 * and a column the parent never typed still answers `unknown`.
 */
export function declaredFacet(data: unknown, table: string | undefined, field: string, minted: ReadonlyMap<string, MintedTable> = NOTHING_MINTED): ColumnFacet {
  const src = table !== undefined && isObject(data) && isObject(data[table]) ? (data[table] as Record<string, unknown>) : undefined;
  // a declared table wins the name, the same law `layerSurfacesOf` keeps below and for the same reason
  if (src === undefined && table !== undefined) {
    const lands = minted.get(table)?.columns.find((column) => column.name === field);
    if (lands !== undefined) return resolveFacet(lands, {});
  }
  const columns = src !== undefined && isObject(src.columns) && Object.values(src.columns).every(isObject) ? (src.columns as Readonly<Record<string, ColumnDecl>>) : undefined;
  return resolveFacet({ name: field, type: 'unknown' }, columns === undefined ? {} : { columns });
}
