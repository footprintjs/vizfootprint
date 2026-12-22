// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { render } from '@testing-library/react';
import * as core from 'vizfootprint/theme';
import * as adapter from './index.js';
import { TOKEN_VARS, FOLLOWING_TOKENS, tokensToCSSVars, slateLight, slateDark, themePresets, VizTheme } from './index.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CSS = readFileSync(path.join(SRC, 'styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

interface Rule {
  readonly selector: string;
  /** The at-rule the rule sits inside, or '' at the top level. */
  readonly media: string;
  readonly declares: Readonly<Record<string, string>>;
}

/** Every style rule of the stylesheet, with the custom properties it declares. One level of at-rule nesting is read. */
function rulesOf(css: string, media = ''): Rule[] {
  const rules: Rule[] = [];
  let at = 0;
  while (at < css.length) {
    const open = css.indexOf('{', at);
    if (open < 0) break;
    const prelude = css.slice(at, open).trim();
    let depth = 1;
    let close = open + 1;
    while (depth > 0) {
      if (css[close] === '{') depth += 1;
      if (css[close] === '}') depth -= 1;
      close += 1;
    }
    const body = css.slice(open + 1, close - 1);
    if (prelude.startsWith('@')) {
      if (media === '' && /^@(media|supports|container)/.test(prelude)) rules.push(...rulesOf(body, prelude));
    } else {
      const declares: Record<string, string> = {};
      for (const m of body.matchAll(/(--vzf-[a-z0-9-]+)\s*:\s*([^;}]+)/g)) declares[m[1]!] = m[2]!.trim();
      rules.push({ selector: prelude.replace(/\s+/g, ' '), media, declares });
    }
    at = close;
  }
  return rules;
}

const RULES = rulesOf(CSS);
const W = ':where(.vzf, .vzf-theme)';
const ROOT_RULE = `${W}:not(${W} *)`;
const DARK_AUTO_RULE = `${W}:where(:not([data-theme="light"])):not(${W} *)`;
const DARK_RULE = `${W}:where([data-theme="dark"])`;
const LIGHT_RULE = `${W}:where([data-theme="light"])`;
const DARK_PREFERENCE = '@media (prefers-color-scheme: dark)';

function declared(selector: string, media = ''): Readonly<Record<string, string>> {
  const found = RULES.filter((r) => r.selector === selector && r.media === media);
  if (found.length !== 1) throw new Error(`expected one rule "${selector}"${media && ` in ${media}`}, found ${found.length}`);
  return found[0]!.declares;
}

const tokenVars: string[] = Object.values(TOKEN_VARS).flatMap((group) => Object.values(group));

/** Every non-test source file under `dir`. */
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return sources(full);
    return /\.(ts|tsx)$/.test(e.name) && !/\.test\./.test(e.name) ? [full] : [];
  });
}

/**
 * Properties a component declares or reads for itself and no theme names yet. Each one is a value a consumer cannot reach through `ThemeTokens`.
 * The list only shrinks: a feature leaves it when its sizes become tokens.
 */
const COMPONENT_VARS = new Set([
  // set at run time from a measurement or a data binding — never a theme's to choose
  '--vzf-scale-hue',
  '--vzf-aside-w',
  // a flow band cell's place once the band wraps onto rows (VizCockpit · flowCellStyles)
  '--vzf-flow-grow',
  '--vzf-flow-basis',
  '--vzf-flow-height',
  // how large a network map is, drawn one to one in a frame that scrolls (VizNetwork · MapFrame)
  '--vzf-map-width',
  '--vzf-map-height',
  // the height a chart with maps of boxes is given: that frame keeps a part of it (VizNetwork · MapNetwork)
  '--vzf-net-height',
  // a time-rail tick's place along the rail, set per tick from the model (TimeRail)
  '--vzf-x',
  // the one control style's two dials, declared on `.vzf-control`
  '--vzf-control-h',
  '--vzf-control-r',
  // the time rail's own dials, declared on `.vzf-rail`: each reads a theme token
  '--vzf-rail-h',
  '--vzf-rail-person',
  '--vzf-rail-agent',
  '--vzf-rail-system',
  '--vzf-rail-future',
  '--vzf-rail-fill',
  '--vzf-rail-flag',
  '--vzf-rail-flag-pole',
  '--vzf-rail-playhead',
  // a scroll box's height ceiling: declared nowhere, read by `.vzf-scroll-y` with a 320px fallback, for a host to set
  '--vzf-scroll-max',
]);

describe('the token table and the stylesheet agree', () => {
  it('names each CSS property once', () => {
    expect(new Set(tokenVars).size).toBe(tokenVars.length);
  });

  const light = tokensToCSSVars(slateLight);
  const dark = tokensToCSSVars(slateDark);
  /** What the dark preset changes, and the light values of the same tokens. */
  const darkChanges = Object.fromEntries(Object.entries(dark).filter(([name, value]) => light[name] !== value));
  const lightOfThose = Object.fromEntries(Object.keys(darkChanges).map((name) => [name, light[name]]));

  it('the stylesheet declares exactly the default preset on the outermost theme root', () => {
    expect(declared(ROOT_RULE)).toEqual(light);
  });

  it('the two dark rules declare exactly what the dark preset changes, and the automatic one only under a dark preference', () => {
    expect(Object.keys(darkChanges).length).toBeGreaterThan(0);
    expect(declared(DARK_AUTO_RULE, DARK_PREFERENCE)).toEqual(darkChanges);
    expect(declared(DARK_RULE)).toEqual(darkChanges);
  });

  it('a forced light element re-declares the same tokens at their light values, and no others', () => {
    expect(declared(LIGHT_RULE)).toEqual(lightOfThose);
  });

  it('a token is declared in the four theme rules and nowhere else in the stylesheet', () => {
    // counted over the WHOLE stylesheet, not over the rules the parser recognised: a declaration
    // inside `@layer`, a nested at-rule, `@keyframes`, or a copy of a theme rule in another
    // at-rule would reset an ancestor's theme, and none of them is one of the four rules below
    const everywhere = [...CSS.matchAll(/(--vzf-[a-z0-9-]+)\s*:/g)].map((m) => m[1]!).filter((name) => tokenVars.includes(name));
    const inThemeRules = [declared(ROOT_RULE), declared(DARK_AUTO_RULE, DARK_PREFERENCE), declared(DARK_RULE), declared(LIGHT_RULE)].flatMap((rule) => Object.keys(rule));
    expect(everywhere.sort()).toEqual(inThemeRules.sort());
  });

  it('the theme rules have zero specificity: every part of each selector sits in :where', () => {
    const outsideWhere = (selector: string): string => {
      let rest = selector;
      for (let before = ''; before !== rest; ) {
        before = rest;
        rest = rest.replace(/:where\([^()]*(\([^()]*\)[^()]*)*\)/g, '');
      }
      return rest;
    };
    for (const selector of [ROOT_RULE, DARK_AUTO_RULE, DARK_RULE, LIGHT_RULE]) {
      expect(outsideWhere(selector)).toMatch(/^(:not\( \*\))?$/);
    }
  });

  it('a theme wrapper takes no box, and only one rule says so', () => {
    const wrapperRules = RULES.filter((r) => /(^|[^-\w])\.vzf-theme(?![-\w])/.test(r.selector.replaceAll(W, '')));
    expect(wrapperRules.map((r) => [r.selector, r.media])).toEqual([['.vzf-theme', '']]);
    expect(CSS.replace(/\s+/g, ' ')).toContain('.vzf-theme { display: contents; }');
  });

  it('a token that follows another has no declaration and carries its fallback at every read', () => {
    const text = CSS + sources(SRC).map((f) => readFileSync(f, 'utf8')).join('\n');
    for (const [name, source] of Object.entries(FOLLOWING_TOKENS)) {
      expect(RULES.filter((r) => name in r.declares)).toEqual([]);
      const reads = [...text.matchAll(new RegExp(`var\\(${name}[^a-z0-9-][^)]*\\)?\\)`, 'g'))].map((m) => m[0]);
      expect(reads.length).toBeGreaterThan(0);
      for (const read of reads) expect(read).toBe(`var(${name}, var(${source}))`);
      expect(Object.keys(light)).not.toContain(name);
    }
  });

  it('every property the stylesheet or a component names is a token or a listed component property', () => {
    const text = CSS + sources(SRC).map((f) => readFileSync(f, 'utf8')).join('\n');
    const named = new Set([...text.matchAll(/--vzf-[a-z0-9-]*[a-z0-9]/g)].map((m) => m[0]));
    // `--vzf-seq-${n}` is written as a prefix in source; the ramp tokens are what it completes to
    named.delete('--vzf-seq');
    const known = new Set([...tokenVars, ...COMPONENT_VARS]);
    expect([...named].filter((name) => !known.has(name))).toEqual([]);
    // and nothing is listed that no file names any more
    expect([...known].filter((name) => !named.has(name))).toEqual([]);
  });

  it('every preset names every token that has a value of its own, and is frozen', () => {
    const ownValue = tokenVars.filter((name) => !(name in FOLLOWING_TOKENS)).sort();
    for (const preset of Object.values(themePresets)) {
      expect(Object.keys(tokensToCSSVars(preset)).sort()).toEqual(ownValue);
      expect(Object.isFrozen(preset) && Object.values(preset).every((group) => Object.isFrozen(group))).toBe(true);
    }
  });
});

describe('<VizTheme>', () => {
  it('re-exports the same plain theme values and functions', () => {
    for (const name of Object.keys(core) as (keyof typeof core)[]) expect(adapter[name]).toBe(core[name]);
  });

  it('declares a partial theme on one wrapper and keeps its children', () => {
    const { container } = render(
      <VizTheme tokens={{ colors: { brand: '#0a7d5a' } }}>
        <span>inside</span>
      </VizTheme>,
    );
    const root = container.firstElementChild as HTMLElement;
    expect(root.className).toBe('vzf vzf-theme');
    expect(root.style.getPropertyValue('--vzf-brand')).toBe('#0a7d5a');
    expect(root.style.getPropertyValue('--vzf-ink')).toBe('');
    expect(root.hasAttribute('data-theme')).toBe(false);
    expect(root.textContent).toBe('inside');
  });

  it('is a root: a component rule, written under `.vzf`, reaches what the theme wraps and nothing else is needed above it', () => {
    const { container } = render(
      <VizTheme>
        <svg className="vzf-chart">
          <text className="vzf-tick">0.5</text>
        </svg>
      </VizTheme>,
    );
    // every component rule in the stylesheet has this shape; the wrapper used to carry only `vzf-theme` and matched none
    expect(RULES.some((r) => r.selector === ':where(.vzf) .vzf-tick')).toBe(true);
    expect(container.querySelector('.vzf-tick')!.matches(':where(.vzf) .vzf-tick')).toBe(true);
    expect(container.querySelector('.vzf-chart')!.matches(':where(.vzf) .vzf-chart')).toBe(true);
    // …and it still takes no box of its own
    expect(CSS.replace(/\s+/g, ' ')).toContain('.vzf-theme { display: contents; }');
  });

  it('a whole preset declares every token that has a value of its own', () => {
    const { container } = render(<VizTheme tokens={slateDark} />);
    const root = container.firstElementChild as HTMLElement;
    for (const name of tokenVars) expect(root.style.getPropertyValue(name) === '').toBe(name in FOLLOWING_TOKENS);
    expect(root.style.getPropertyValue('--vzf-paper')).toBe(slateDark.colors.paper);
  });

  it('stamps a forced mode and keeps the host class', () => {
    const { container } = render(<VizTheme mode="dark" className="mine" />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.getAttribute('data-theme')).toBe('dark');
    expect(root.className).toBe('vzf vzf-theme mine');
    expect(root.getAttribute('style')).toBeNull();
  });

  it('an inner theme declares only what it names', () => {
    const { container } = render(
      <VizTheme tokens={{ colors: { brand: '#111111', ink: '#222222' } }}>
        <VizTheme tokens={{ colors: { brand: '#333333' } }} />
      </VizTheme>,
    );
    const inner = container.querySelectorAll('.vzf-theme')[1] as HTMLElement;
    expect(inner.style.getPropertyValue('--vzf-brand')).toBe('#333333');
    expect(inner.style.getPropertyValue('--vzf-ink')).toBe('');
  });
});
