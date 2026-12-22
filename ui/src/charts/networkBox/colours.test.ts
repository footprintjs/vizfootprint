import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { themePresets, TOKEN_VARS } from 'vizfootprint/theme';
import { contrast } from '../../../../src/theme/accent.js';
import { TONES } from './texts.js';

/** The rule of the stylesheet for exactly this selector, as the pairs it declares. */
const CSS = readFileSync(new URL('../../styles.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
function rule(selector: string): Readonly<Record<string, string>> {
  const at = CSS.split('}').map((block) => block.split('{')).find(([names]) => names!.split(',').some((name) => name.trim() === `:where(.vzf) ${selector}`));
  if (at === undefined) throw new Error(`no rule for ${selector}`);
  return Object.fromEntries(at.at(-1)!.split(';').filter((line) => line.includes(':')).map((line) => line.split(':').map((part) => part.trim()) as [string, string]));
}

describe('the colours of a box', () => {
  const rgb = (hex: string) => {
    expect(hex).toMatch(/^#[0-9a-f]{6}$/i);
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255] as const;
  };
  const tokenOf = (value: string | undefined) => {
    const token = Object.entries(TOKEN_VARS.colors).find(([, name]) => value === `var(${name})`)?.[0];
    if (token === undefined) throw new Error(`${String(value)} is no colour of the theme`);
    return token as keyof typeof TOKEN_VARS.colors;
  };
  const GROUND = tokenOf(rule('.vzf-net-box-ground')['fill']);
  const PILL = tokenOf(rule('.vzf-net-box-pill')['fill']);
  const words = tokenOf(rule('.vzf-net-box text')['fill']);
  const pairs = [
    ['the name', tokenOf(rule('.vzf-net-box .vzf-net-box-name')['fill']), GROUND, 4.5],
    ['the other words', words, GROUND, 4.5],
    ['the badge', words, PILL, 4.5],
    ...TONES.map((tone) => [`the sign of ${tone}`, tokenOf(rule(`.vzf-net-box-sign.vzf-tone-${tone}`)['fill']), GROUND, 3] as const),
    ...TONES.map((tone) => [`the mark in the sign of ${tone}`, tokenOf(rule('.vzf-net-box-sign-mark')['stroke']), tokenOf(rule(`.vzf-net-box-sign.vzf-tone-${tone}`)['fill']), 3] as const),
    ['the border of a selected box', tokenOf(rule('.vzf-net-box.vzf-selected .vzf-net-box-ground')['stroke']), GROUND, 3],
    ['the border of an excluded box', tokenOf(rule('.vzf-net-box.vzf-excluded .vzf-net-box-ground')['stroke']), GROUND, 3],
    ['the border of a focused box', tokenOf(rule('.vzf-net-box.vzf-focused .vzf-net-box-ground')['stroke']), GROUND, 3],
  ] as const;

  it.each(Object.entries(themePresets))('%s has contrast enough for each', (_name, { colors }) => {
    for (const [what, ink, on, least] of pairs) expect(contrast(rgb(colors[ink]!), rgb(colors[on]!)), what).toBeGreaterThanOrEqual(least);
  });

  it('with colours the system forces, every part names one, and the name too, whose own rule is the stronger one', () => {
    // the stylesheet has a block of forced colours for each part of the library: here count the rules that name the box
    const forced = [...CSS.matchAll(/@media \(forced-colors: active\) \{([^@]*?)\n\}/g)].map(([, block]) => block!).join('\n');
    const painted = [...forced.matchAll(/:where\(\.vzf\) ([^{]+) \{([^}]*)\}/g)].map(([, selector, body]) => [selector, body!.trim()]).filter(([selector]) => selector!.includes('vzf-net-box'));
    expect(painted).toEqual([
      ['.vzf-net-box :is(text, .vzf-net-box-name)', 'fill: CanvasText;'],
      ['.vzf-net-box-ground', 'fill: Canvas; stroke: CanvasText;'],
      ['.vzf-net-box-pill', 'fill: Canvas; stroke: CanvasText;'],
      ['.vzf-net-box .vzf-net-box-sign', 'fill: CanvasText;'],
      ['.vzf-net-box-sign-mark', 'stroke: Canvas;'],
      ['.vzf-net-box:is(.vzf-selected, .vzf-excluded, .vzf-focused) .vzf-net-box-ground', 'stroke: Highlight;'],
    ]);
  });

  it('each tone has a colour of its own', () => {
    expect(new Set(TONES.map((tone) => rule(`.vzf-net-box-sign.vzf-tone-${tone}`)['fill'])).size).toBe(3);
  });
});
