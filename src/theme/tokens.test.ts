import { describe, expect, it } from 'vitest';
import { accentColors, mergeTokens, slateDark, slateLight, tokensToCSSVars, type ThemeTokens } from 'vizfootprint/theme';

describe('tokensToCSSVars', () => {
  it('emits only what a partial theme names', () => {
    expect(tokensToCSSVars({ colors: { brand: '#0a7d5a' }, radii: { sm: '2px' } })).toEqual({ '--vzf-brand': '#0a7d5a', '--vzf-r-sm': '2px' });
  });

  it('treats no theme, an undefined group and an undefined field as omissions', () => {
    expect(tokensToCSSVars()).toEqual({});
    expect(tokensToCSSVars(null)).toEqual({});
    expect(tokensToCSSVars({ colors: undefined, fontFamily: null, radii: { sm: undefined, lg: null, md: '4px' } } as unknown as ThemeTokens)).toEqual({ '--vzf-r-md': '4px' });
    expect(tokensToCSSVars(Object.assign(Object.create(null) as object, { radii: { md: '4px' } }))).toEqual({ '--vzf-r-md': '4px' });
  });

  it.each([
    ['an unknown group', { colours: { brand: '#000' } }, 'unknown token group "colours"'],
    ['an inherited group name', { constructor: { brand: '#000' } }, 'unknown token group "constructor"'],
    ['a theme that is not a plain object', new Map([['colors', {}]]), 'a theme must be a plain object'],
    ['an array as the theme', [{ colors: {} }], 'a theme must be a plain object'],
    ['a string as the theme', 'dark', 'a theme must be a plain object'],
    ['a group that is not an object', { colors: '#000' }, 'token group "colors" must be a plain object'],
    ['an array group', { colors: ['#000'] }, 'token group "colors" must be a plain object'],
    ['a class instance as a group', { colors: new Date(0) }, 'token group "colors" must be a plain object'],
    ['an own __proto__ group', JSON.parse('{"__proto__":{"brand":"#000"}}'), 'unknown token group "__proto__"'],
    ['a separator inside a quote', { fontFamily: { body: '"A;B"' } }, 'token "fontFamily.body" must be one non-empty CSS value'],
    ['an unclosed comment', { colors: { brand: 'red/*' } }, 'token "colors.brand" must be one non-empty CSS value'],
    ['a comment close', { colors: { brand: 'red*/' } }, 'token "colors.brand" must be one non-empty CSS value'],
    ['an escape that spells url(', { colors: { brand: 'u\\72l(a")") x' } }, 'token "colors.brand" must be one non-empty CSS value'],
    ['an escaped quote', { fontFamily: { body: '"a\\"b"' } }, 'token "fontFamily.body" must be one non-empty CSS value'],
    ['an open square bracket', { colors: { brand: 'x [' } }, 'token "colors.brand" must be one non-empty CSS value'],
    ['a stray closing square bracket', { colors: { brand: 'x ]' } }, 'token "colors.brand" must be one non-empty CSS value'],
    ['brackets closed out of order', { colors: { brand: 'a(b[c)d]' } }, 'token "colors.brand" must be one non-empty CSS value'],
    ['an unquoted url', { colors: { brand: 'url(a")") x' } }, 'token "colors.brand" must be one non-empty CSS value'],
    ['a carriage return inside a quote', { fontFamily: { body: '"a\rb"' } }, 'token "fontFamily.body" must be one non-empty CSS value'],
    ['a form feed inside a quote', { fontFamily: { body: '"a\fb"' } }, 'token "fontFamily.body" must be one non-empty CSS value'],
    ['a tab', { fontFamily: { body: 'a\tb' } }, 'token "fontFamily.body" must be one non-empty CSS value'],
    ['a comment inside a function', { colors: { brand: 'rgb(1 2 3 /* x */)' } }, 'token "colors.brand" must be one non-empty CSS value'],
    ['an open quote', { fontFamily: { body: '"Inter' } }, 'token "fontFamily.body" must be one non-empty CSS value'],
    ['a newline inside a quote', { fontFamily: { body: '"In\nter"' } }, 'token "fontFamily.body" must be one non-empty CSS value'],
    ['an open bracket', { colors: { brand: 'rgb(1, 2, 3' } }, 'token "colors.brand" must be one non-empty CSS value'],
    ['a stray closing bracket', { colors: { brand: 'red)' } }, 'token "colors.brand" must be one non-empty CSS value'],
    ['a trailing backslash', { colors: { brand: 'red\\' } }, 'token "colors.brand" must be one non-empty CSS value'],
    ['an unknown field', { colors: { brnad: '#000' } }, 'unknown token "colors.brnad"'],
    ['an inherited field name', { colors: { toString: '#000' } }, 'unknown token "colors.toString"'],
    ['a number', { typography: { scale: 1.2 } }, 'token "typography.scale" must be one non-empty CSS value'],
    ['an empty value', { colors: { brand: '  ' } }, 'token "colors.brand" must be one non-empty CSS value'],
    ['a value that ends its declaration', { colors: { brand: 'red; background: url(x)' } }, 'token "colors.brand" must be one non-empty CSS value'],
    ['a value that closes its rule', { fontFamily: { body: 'x } body { color: red' } }, 'token "fontFamily.body" must be one non-empty CSS value'],
  ])('refuses %s, naming it', (_case, tokens, message) => {
    expect(() => tokensToCSSVars(tokens as unknown as ThemeTokens)).toThrow(message);
    expect(() => tokensToCSSVars(tokens as unknown as ThemeTokens)).toThrow(TypeError);
  });
});

describe('one CSS value', () => {
  it.each([
    ['a font stack with quotes', { fontFamily: { body: '"Inter", \'Segoe UI\', sans-serif' } }],
    ['nested functions', { colors: { brand: 'color-mix(in srgb, var(--x, rgb(1 2 3)) 40%, white)' } }],
    ['a bracket inside a quote', { fontFamily: { body: '"a(b"' } }],
    ['a quoted url', { colors: { brand: 'url( "a.png")' } }],
    ['square brackets', { spacing: { md: 'calc(1px * [x])' } }],
    ['an alpha slash', { colors: { brand: 'rgb(1 2 3 / 50%)' } }],
  ])('accepts %s', (_case, tokens) => {
    expect(Object.keys(tokensToCSSVars(tokens as ThemeTokens))).toHaveLength(1);
  });
});

describe('mergeTokens', () => {
  it('lays the second theme over the first, field by field', () => {
    const merged = mergeTokens({ colors: { brand: '#111', ink: '#222' } }, { colors: { brand: '#333' }, radii: { sm: '1px' } });
    expect(merged).toEqual({ colors: { brand: '#333', ink: '#222' }, radii: { sm: '1px' } });
  });

  it('an undefined field keeps the base value, and neither input is changed', () => {
    const base: ThemeTokens = { colors: { brand: '#111' } };
    const over = { colors: { brand: undefined } } as ThemeTokens;
    expect(mergeTokens(base, over)).toEqual({ colors: { brand: '#111' } });
    expect(base).toEqual({ colors: { brand: '#111' } });
  });

  it('refuses what the emitter refuses, in either argument', () => {
    expect(() => mergeTokens({ colours: {} } as unknown as ThemeTokens, {})).toThrow('unknown token group "colours"');
    expect(() => mergeTokens({}, { colors: { brand: 'a;b' } })).toThrow('token "colors.brand"');
    expect(mergeTokens({}, null as unknown as ThemeTokens)).toEqual({});
  });

  it('the dark preset is the light one with a dark ground', () => {
    expect(slateDark.spacing).toEqual(slateLight.spacing);
    expect(slateDark.colors.brand).toBe(slateLight.colors.brand);
    expect(slateDark.colors.paper).not.toBe(slateLight.colors.paper);
  });
});

describe('accentColors', () => {
  it('derives the deep shade, the tint and the ink over the base', () => {
    expect(accentColors('brand', '#3366ff')).toEqual({ brand: '#3366ff', brandDeep: '#264bbd', brandTint: '#dee7ff', onBrand: '#ffffff' });
  });

  it('expands a three-digit hex', () => {
    expect(accentColors('ok', '#0f0').ok).toBe('#00ff00');
  });

  it('mixes the tint toward the dark ground in dark mode', () => {
    const light = accentColors('user', '#0055cc');
    const dark = accentColors('user', '#0055cc', 'dark');
    expect(dark.user).toBe(light.user);
    expect(dark.userTint).not.toBe(light.userTint);
  });

  it.each([
    ['#ffee88', '#1b2430'],
    ['#33ccff', '#1b2430'],
    ['#ff8800', '#1b2430'],
    ['#c8c8c8', '#1b2430'],
    ['#f2a02c', '#1b2430'],
    ['#7c5cff', '#ffffff'],
    ['#101826', '#ffffff'],
  ])('over %s the ink with the higher contrast is %s', (base, ink) => {
    expect(accentColors('agent', base).onAgent).toBe(ink);
  });

  it('refuses a role or a mode it does not have', () => {
    expect(() => accentColors('bogus' as 'brand', '#000')).toThrow('no role "bogus"');
    expect(() => accentColors('brand', '#000', 'auto' as 'dark')).toThrow('mode must be "light" or "dark"');
  });

  it('feeds the token emitter', () => {
    expect(tokensToCSSVars({ colors: accentColors('danger', '#cc0033') })['--vzf-on-danger']).toBe('#ffffff');
  });

  it.each(['red', 'rgb(1,2,3)', '#12', '#12345', '#1234567', '#12345678', '', 7])('refuses %s', (bad) => {
    expect(() => accentColors('brand', bad as string)).toThrow(TypeError);
  });
});
