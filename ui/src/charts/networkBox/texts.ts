/** WHAT A BOX SAYS, from the cells of its row: the texts to draw, and all of them in one name for a person who cannot see it. */
import { isolate, quote } from 'vizfootprint/def';
import { blank, cellName } from '../../binding/network/words.js';
import { numberText } from '../../primitives/amount.js';

/** The words a `tone` cell may hold. Any other value is neutral. */
export const TONES = ['good', 'warning', 'bad'] as const;
export type Tone = (typeof TONES)[number];

/** The cells of one node. */
export interface BoxCells {
  /** What the chart calls it (`../VizNetwork/nodeName.ts`), which is what the sentences call it too. */
  readonly name: string;
  readonly subtitle?: unknown;
  readonly status?: unknown;
  readonly tone?: unknown;
  readonly badge?: unknown;
}

/** The whole texts of one box, before any is cut. One that has nothing to say is not there. */
export interface BoxTexts {
  readonly name: string;
  readonly subtitle?: string;
  readonly status?: string;
  readonly tone?: Tone;
  readonly badge?: string;
}

/** A cell that is no name: a number is an amount, written as the charts write one. */
const said = (cell: unknown): string => (typeof cell === 'number' ? numberText(cell) : cellName(cell));

const some = <Name extends string>(name: Name, cell: unknown): { readonly [name in Name]?: string } => {
  const text = said(cell);
  return blank(text) ? {} : { [name]: text } as { readonly [name in Name]: string };
};

/** A blank cell says nothing. A 0 is a value. */
export function boxTexts({ name, subtitle, status, tone, badge }: BoxCells): BoxTexts {
  const known = TONES.find((word) => word === tone);
  return {
    name: blank(name) ? quote(name) : name, // a box always has a name to press it by
    ...some('subtitle', subtitle),
    // a tone with no status beside it says its own word, so the sign never stands alone
    ...some('status', known !== undefined && blank(said(status)) ? known : status),
    ...(known && { tone: known }),
    ...some('badge', badge),
  };
}

/** Everything a box says, whole, for its accessible name and its title. The word of the tone is in it. */
export function boxName({ name, subtitle, status, tone, badge }: BoxTexts): string {
  const state = status !== undefined && [isolate(status), ...(tone && tone !== status ? [`(${tone})`] : [])].join(' ');
  return [isolate(name), subtitle && isolate(subtitle), state, badge && isolate(badge)].filter(Boolean).join(' · ');
}
