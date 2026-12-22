/**
 * HOW BIG A BOX IS, said here and nowhere else. The layout keeps this room free, the lines stop at this border and the
 * drawing writes on these rows. It reads which channels are bound and never what they hold, so all boxes of a chart
 * have one size and nothing is measured. The reasons are in `./README.md`.
 */

/** The channels a box may show below its name, by the column each is bound to. The badge stands beside the name and takes no room of its own. */
export interface BoxChannels {
  readonly subtitle?: string | undefined;
  readonly status?: string | undefined;
  readonly tone?: string | undefined;
}

/** The size of every box of one chart, in pixels, and where its words stand. */
export interface BoxSize {
  readonly width: number;
  readonly height: number;
  /** What every length in the box is multiplied by. */
  readonly textScale: number;
  /** The baseline of each row, from the top of the box. A row nothing is bound to is not there. */
  readonly rows: { readonly name: number; readonly subtitle?: readonly number[]; readonly status?: number };
}

/** Pixels at text scale 1. */
export const BOX = {
  width: 168,
  /** Room for a few letters beside the widest badge. */
  leastWidth: 80,
  padX: 12,
  padY: 10,
  name: { font: 12, line: 16 },
  small: { font: 10, line: 13 },
  subtitleLines: 2,
  /** The space above the status. */
  gap: 4,
} as const;

/** How wide one letter of a fixed-width font is, for a font 1 px high. */
export const LETTER = 0.6;

/** `value` when a length can be made of it. */
const lengthOr = (fallback: number, value: number | undefined): number => (value !== undefined && Number.isFinite(value) && value > 0 ? value : fallback);

/** From the top of a line to its baseline. */
const baseline = ({ font, line }: { readonly font: number; readonly line: number }): number => line / 2 + font * 0.35;

/** The size of a box. `width` is the host's, in pixels. A width or a scale that is none gives the default, and a width too narrow for a few letters is widened to them. */
export function boxSize(bound: BoxChannels, { textScale: scale, width }: { readonly textScale?: number; readonly width?: number | undefined } = {}): BoxSize {
  const { padY, name, small, gap, subtitleLines } = BOX;
  const textScale = lengthOr(1, scale);
  const subtitle: number[] = [];
  let status: number | undefined;
  let bottom = padY + name.line;
  if (bound.subtitle !== undefined) {
    for (let i = 0; i < subtitleLines; i += 1, bottom += small.line) subtitle.push(bottom + baseline(small));
  }
  if (bound.status !== undefined || bound.tone !== undefined) {
    bottom += gap;
    status = bottom + baseline(small);
    bottom += small.line;
  }
  return {
    width: Math.ceil(Math.max(lengthOr(BOX.width * textScale, width), BOX.leastWidth * textScale)),
    height: Math.ceil((bottom + padY) * textScale),
    textScale,
    rows: {
      name: (padY + baseline(name)) * textScale,
      ...(subtitle.length > 0 && { subtitle: subtitle.map((y) => y * textScale) }),
      ...(status !== undefined && { status: status * textScale }),
    },
  };
}
