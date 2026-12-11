/**
 * What the stylesheet says of the time bar and the one control style.
 *
 * | case                         | the stylesheet                                                          |
 * |------------------------------|-------------------------------------------------------------------------|
 * | the one control              | 36 px high, 8 px corners, one hover, one focus ring, one pressed look    |
 * | the segmented group          | one control high                                                        |
 * | every colour the bar draws   | a theme token (`var(--vzf-…)`), never a literal colour                   |
 * | light and dark               | every neutral the bar reads is declared by the light root AND re-declared by both dark rules |
 * | the old strip                | gone: no fixed-width black rail, no mode toggle, no compact strip        |
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../styles.css'), 'utf8');

/** Every rule (selector + body) whose selector names one of the classes. */
function rulesFor(...classes: string[]): { selector: string; body: string }[] {
  const found: { selector: string; body: string }[] = [];
  const rule = /([^{}]+)\{([^{}]*)\}/g;
  for (let m = rule.exec(css); m !== null; m = rule.exec(css)) {
    const selector = m[1]!.replace(/\/\*[\s\S]*?\*\//g, '').trim();
    if (classes.some((c) => new RegExp(`\\.${c}(?![\\w-])`).test(selector))) found.push({ selector, body: m[2]! });
  }
  return found;
}
const declared = (selectorStart: string): string => {
  const at = css.indexOf(selectorStart);
  expect(at, selectorStart).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

const BAR = ['vzf-control', 'vzf-segmented', 'vzf-timebar', 'vzf-timebar-seek', 'vzf-timebar-now', 'vzf-timebar-count', 'vzf-timebar-step', 'vzf-timebar-of', 'vzf-timebar-where', 'vzf-timebar-scope', 'vzf-rail', 'vzf-rail-track', 'vzf-rail-line', 'vzf-rail-done', 'vzf-rail-tick', 'vzf-rail-mark', 'vzf-rail-flag', 'vzf-rail-now', 'vzf-rail-playhead', 'vzf-cockpit-below', 'vzf-strip-label'];

describe('the one control style', () => {
  it('is 36 px high with 8 px corners, as two dials a host may tune', () => {
    const control = declared(':where(.vzf) .vzf-control {');
    expect(control).toContain('--vzf-control-h: 36px');
    expect(control).toContain('--vzf-control-r: 8px');
    expect(control).toContain('height: var(--vzf-control-h)');
    expect(control).toContain('border-radius: var(--vzf-control-r)');
    expect(declared(':where(.vzf) .vzf-segmented {')).toContain('height: 36px');
  });

  it('has one hover, one focus ring and one pressed look', () => {
    const selectors = rulesFor('vzf-control').map((r) => r.selector);
    expect(selectors.some((s) => s.includes('.vzf-control:hover'))).toBe(true);
    expect(selectors.some((s) => s.includes('.vzf-control:focus-visible'))).toBe(true);
    expect(selectors.some((s) => s.includes('[aria-pressed="true"]') && s.includes('[aria-expanded="true"]') && s.includes(':active'))).toBe(true);
  });
});

describe('light and dark', () => {
  const used = [...new Set(rulesFor(...BAR).flatMap((r) => [...r.body.matchAll(/var\((--vzf-[a-z0-9-]+)/g)].map((m) => m[1]!)))];
  const root = declared(':where(.vzf, .vzf-theme):not(:where(.vzf, .vzf-theme) *) {');
  const darkAuto = css.slice(css.indexOf(':where(.vzf, .vzf-theme):where(:not([data-theme="light"]))'));
  const dark = declared(':where(.vzf, .vzf-theme):where([data-theme="dark"]) {');
  const own = (name: string): boolean => rulesFor(...BAR).some((r) => r.body.includes(`${name}:`));

  it('every colour the bar draws is a theme token, never a literal', () => {
    for (const { selector, body } of rulesFor(...BAR)) expect(body, selector).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\b(rgb|hsl)a?\(/);
  });

  it('every token the bar reads is declared by the theme root, is one of the bar’s own dials, or is the place the rail writes on a tick', () => {
    expect(used.length).toBeGreaterThan(10);
    for (const name of used) expect(root.includes(`${name}:`) || own(name) || name === '--vzf-x', name).toBe(true);
  });

  it('every neutral the bar reads changes with the mode, in both dark rules', () => {
    for (const name of used.filter((n) => /--vzf-(surface|ink|line|paper)/.test(n))) {
      expect(dark, name).toContain(`${name}:`);
      expect(darkAuto.slice(0, darkAuto.indexOf('}')), name).toContain(`${name}:`);
    }
  });
});

describe('the old strip is gone', () => {
  it('no fixed-width rail of black bars, no mode toggle, no compact strip', () => {
    for (const gone of ['.vzf-tl-dot', '.vzf-tl-node', '.vzf-timeline', '.vzf-mode-toggle', '.vzf-compact', '--vzf-rail-w', '.vzf-past-banner']) expect(css, gone).not.toContain(gone);
  });
});
