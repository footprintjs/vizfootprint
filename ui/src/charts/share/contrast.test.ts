/**
 * THE COLOUR CLAIMS OF THE LOOK, measured. WCAG contrast (1 to 21) between the
 * colours `ShareMark` paints, for every mark colour of a grid, on THREE grounds
 * of the light and of the dark theme: the page (`paper`), a panel (`surface`)
 * and a raised panel (`surfaceRaised`). The fourth surface token, the sunken
 * one, is measured apart and named. The numbers under test are the ones the
 * drawing uses (`CONTEXT_OPACITY`, `SHARE_INK`), so changing the look moves
 * this test.
 *
 * | claim                                                                          | holds for                         |
 * |--------------------------------------------------------------------------------|-----------------------------------|
 * | where the solid part ends can be seen at 3:1: by fill, or else by the level line | every colour of the grid, on the three grounds |
 * | fill alone is NOT enough                                                        | fails for a counted share of them |
 * | the HATCH of a part that is not known (ink) against the muted total it lies on reaches 6:1 | every colour of the grid, on all FOUR grounds |
 * | the muted fill of the total alone never reaches 3:1 against the page           | every colour of the grid          |
 * | the total's edge (the mark's colour, full strength) reaches 3:1 against the page | the default brand, both themes, the three grounds |
 * | NOT claimed: 3:1 for the edge of a colour that is itself faint on the page     | `#ffd400` on white is 1.4:1       |
 * | NOT claimed: where the part ends at 3:1 on the dark theme's SUNKEN surface     | worst there is 2.98:1; the light theme's sunken surface holds (3.18) |
 */
import { describe, expect, it } from 'vitest';
import { slateDark, slateLight } from '../../theme/presets.js';
import { TOKEN_VARS } from '../../theme/tokens.js';
import { CONTEXT_OPACITY, SHARE_INK } from './ShareMark.js';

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
/** The three grounds the claims are made on: the page, a panel, a raised panel. */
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
  /** the hatch of a part that is not known (the ink) against the muted context it is drawn on */
  readonly hatch: number;
}

const casesOn = (grounds: (t: (typeof THEMES)[keyof typeof THEMES]) => readonly string[]): Case[] =>
  Object.entries(THEMES).flatMap(([theme, tokens]) =>
    grounds(tokens).flatMap((ground) =>
      COLOURS.map((colour) => {
        const [solid, page, ink] = [rgb(colour), rgb(ground), rgb(tokens.ink)];
        const context = over(solid, page, CONTEXT_OPACITY);
        return { theme, colour, ground, fill: contrast(solid, context), level: Math.min(contrast(ink, solid), contrast(ink, context)), outline: contrast(solid, page), muted: contrast(context, page), hatch: contrast(ink, context) };
      }),
    ),
  );
const CASES = casesOn(groundsOf);
/** The fourth surface token (`--vzf-surface-3`), measured apart: not every claim reaches it. */
const SUNKEN = casesOn((t) => [t.surfaceSunken]);

describe('the look of a highlighted part, by measured contrast', () => {
  it('the level line and the hatch are drawn in the token these themes define as their ink', () => {
    expect(SHARE_INK).toBe(`var(${TOKEN_VARS.colors.ink})`);
    expect(CASES).toHaveLength(2 * 3 * COLOURS.length);
    expect(SUNKEN).toHaveLength(2 * COLOURS.length);
    expect(COLOURS.length).toBeGreaterThan(5000);
  });

  it('WHERE THE SOLID PART ENDS reaches 3:1 for every colour on the page, a panel and a raised panel of both themes: by fill, or else by the level line', () => {
    const failing = CASES.filter((c) => Math.max(c.fill, c.level) < 3);
    expect(failing).toEqual([]);
  });

  it('…and on the fourth ground, the sunken surface: the light theme holds, the dark one is just under for a few colours — NOT CLAIMED, and pinned so nobody writes "every ground"', () => {
    const worst = (theme: string): number => Math.min(...SUNKEN.filter((c) => c.theme === theme).map((c) => Math.max(c.fill, c.level)));
    expect(worst('light')).toBeCloseTo(3.18, 2);
    expect(worst('dark')).toBeCloseTo(2.98, 2);
    expect(SUNKEN.filter((c) => Math.max(c.fill, c.level) < 3).every((c) => c.theme === 'dark')).toBe(true);
  });

  it('THE HATCH of a part that is not known stands at 6:1 or better against the muted total it lies on, for every colour, on all four grounds of both themes', () => {
    const all = [...CASES, ...SUNKEN];
    expect(all.filter((c) => c.hatch < 6)).toEqual([]);
    expect(Math.min(...all.map((c) => c.hatch))).toBeCloseTo(6.12, 2);
    // a colour equal to the page still shows its hatch: the near-black bar of the dark theme
    const nearBlack = CASES.find((c) => c.theme === 'dark' && c.colour === '#101826' && c.ground === slateDark.colors.surface)!;
    expect(nearBlack.outline).toBeLessThan(1.1);
    expect(nearBlack.hatch).toBeGreaterThan(14);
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

  it('THE TOTAL’S SHAPE rests on its edge: the muted fill never reaches 3:1 against the page, and the edge, the default brand at full strength, does on the three grounds of both themes', () => {
    expect(Math.max(...CASES.map((c) => c.muted))).toBeLessThan(3);
    expect(slateDark.colors.brand).toBe(slateLight.colors.brand);
    const brand = CASES.filter((c) => c.colour === slateLight.colors.brand);
    expect(brand).toHaveLength(6);
    for (const c of brand) expect(c.outline).toBeGreaterThanOrEqual(3);
    // …while the brand's own solid part against its context is NOT 3:1 on every ground: the level line is not only for odd colours
    expect(Math.min(...brand.map((c) => c.fill))).toBeLessThan(3);
  });

  it('NOT CLAIMED, and pinned so nobody writes it: a colour faint on the page has a faint edge, exactly as its ordinary bar is faint', () => {
    const yellow = CASES.find((c) => c.theme === 'light' && c.colour === '#ffd400' && c.ground === slateLight.colors.surface)!;
    expect(yellow.outline).toBeCloseTo(1.43, 2);
  });
});
