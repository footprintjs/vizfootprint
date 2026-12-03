/**
 * THE COLOUR CLAIMS OF THE LOOK, measured. WCAG contrast (1 to 21) between the
 * colours `ShareMark` paints, for every mark colour of a grid, on every ground
 * of the light and the dark theme. The numbers under test are the ones the
 * drawing uses (`CONTEXT_OPACITY`, `LEVEL_INK`), so changing the look moves
 * this test.
 *
 * | claim                                                                          | holds for                         |
 * |--------------------------------------------------------------------------------|-----------------------------------|
 * | where the solid part ends can be seen at 3:1: by fill, or else by the level line | every colour of the grid          |
 * | fill alone is NOT enough                                                        | fails for a counted share of them |
 * | the muted fill of the total alone never reaches 3:1 against the page           | every colour of the grid          |
 * | the total's outline (the mark's colour, full strength) reaches 3:1 against the page | the default brand, both themes |
 * | NOT claimed: 3:1 for the outline of a colour that is itself faint on the page  | `#ffd400` on white is 1.4:1       |
 */
import { describe, expect, it } from 'vitest';
import { slateDark, slateLight } from '../../theme/presets.js';
import { TOKEN_VARS } from '../../theme/tokens.js';
import { CONTEXT_OPACITY, LEVEL_INK } from './ShareMark.js';

type Rgb = readonly [number, number, number];

const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb;
const luminance = (c: Rgb): number => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as unknown as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Rgb, b: Rgb): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
/** A colour at `alpha` over a ground, as a browser composites `fill-opacity`. */
const over = (c: Rgb, ground: Rgb, alpha: number): Rgb => c.map((v, i) => v * alpha + ground[i]! * (1 - alpha)) as unknown as Rgb;

const THEMES = { light: slateLight.colors, dark: slateDark.colors } as const;
/** Every ground a chart can stand on: the page, a panel, a raised panel. */
const groundsOf = (t: (typeof THEMES)[keyof typeof THEMES]): readonly string[] => [t.paper, t.surface, t.surfaceRaised];

/** A host `colorOf` palette (the gallery's), the library's own accents and scale hues, a light brand, and the extremes. */
const NAMED = ['#2f80f0', '#7c5cff', '#f2568f', '#2e9d52', '#f2a02c', '#16a34a', '#f43f5e', '#b45309', '#e0913a', '#8a7a14', '#b03ad6', '#ffd400', '#ffffff', '#000000', '#101826', '#e6edf6', '#808080'];
/** …and the whole cube in steps of 15, so no colour between the named ones is assumed. */
const CUBE: string[] = [];
for (let r = 0; r <= 255; r += 15) for (let g = 0; g <= 255; g += 15) for (let b = 0; b <= 255; b += 15) CUBE.push('#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''));
const COLOURS = [...NAMED, ...CUBE];

interface Case {
  readonly theme: string;
  readonly colour: string;
  readonly ground: string;
  /** solid part against the muted context beside it */
  readonly fill: number;
  /** the level line against the weaker of its two neighbours, the solid part and the context */
  readonly level: number;
  /** the total's outline (the mark's colour) against the page */
  readonly outline: number;
  /** the muted context fill against the page */
  readonly muted: number;
}

const CASES: Case[] = Object.entries(THEMES).flatMap(([theme, tokens]) =>
  groundsOf(tokens).flatMap((ground) =>
    COLOURS.map((colour) => {
      const [solid, page, ink] = [rgb(colour), rgb(ground), rgb(tokens.ink)];
      const context = over(solid, page, CONTEXT_OPACITY);
      return { theme, colour, ground, fill: contrast(solid, context), level: Math.min(contrast(ink, solid), contrast(ink, context)), outline: contrast(solid, page), muted: contrast(context, page) };
    }),
  ),
);

describe('the look of a highlighted part, by measured contrast', () => {
  it('the level line is drawn in the token these themes define as their ink', () => {
    expect(LEVEL_INK).toBe(`var(${TOKEN_VARS.colors.ink})`);
    expect(CASES).toHaveLength(2 * 3 * COLOURS.length);
    expect(COLOURS.length).toBeGreaterThan(5000);
  });

  it('WHERE THE SOLID PART ENDS reaches 3:1 for every colour on every ground of both themes: by fill, or else by the level line', () => {
    const failing = CASES.filter((c) => Math.max(c.fill, c.level) < 3);
    expect(failing).toEqual([]);
  });

  it('…and the level line is what carries it: fill alone is under 3:1 for a large share of colours, a light brand on white among them', () => {
    const faint = CASES.filter((c) => c.fill < 3);
    expect(faint.length / CASES.length).toBeGreaterThan(0.3);
    const yellow = CASES.find((c) => c.theme === 'light' && c.colour === '#ffd400' && c.ground === slateLight.colors.surface)!;
    expect(yellow.fill).toBeLessThan(1.5);
    expect(yellow.level).toBeGreaterThan(12);
    // every one of those is carried by the line, at 3:1 or better against BOTH of its neighbours
    for (const c of faint) expect(c.level).toBeGreaterThanOrEqual(3);
  });

  it('THE TOTAL’S SHAPE rests on its outline: the muted fill never reaches 3:1 against the page, and the outline, the default brand at full strength, does on every ground of both themes', () => {
    expect(Math.max(...CASES.map((c) => c.muted))).toBeLessThan(3);
    expect(slateDark.colors.brand).toBe(slateLight.colors.brand);
    const brand = CASES.filter((c) => c.colour === slateLight.colors.brand);
    expect(brand).toHaveLength(6);
    for (const c of brand) expect(c.outline).toBeGreaterThanOrEqual(3);
    // …while the brand's own solid part against its context is NOT 3:1 on every ground: the level line is not only for odd colours
    expect(Math.min(...brand.map((c) => c.fill))).toBeLessThan(3);
  });

  it('NOT CLAIMED, and pinned so nobody writes it: a colour faint on the page has a faint outline, exactly as its ordinary bar is faint', () => {
    const yellow = CASES.find((c) => c.theme === 'light' && c.colour === '#ffd400' && c.ground === slateLight.colors.surface)!;
    expect(yellow.outline).toBeCloseTo(1.43, 2);
  });
});
