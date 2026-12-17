import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { expect, it } from 'vitest';
import {
  accentColors, accessibleDark, accessibleLight, mergeTokens, slateDark, slateLight,
  themePresets, GROUP_TOKEN_VARS, TOKEN_VARS, tokensToCSSVars, type ThemePresetName,
} from 'vizfootprint/theme';

it('bundles the public theme source alone for browsers without React, D3 or a DOM adapter', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const result = buildSync({
    absWorkingDir: root, entryPoints: ['src/theme/index.ts'], bundle: true,
    platform: 'browser', format: 'esm', write: false, metafile: true,
  });
  expect(Object.keys(result.metafile.inputs).sort()).toEqual([
    'src/theme/accent.ts', 'src/theme/groupTokens.ts', 'src/theme/index.ts', 'src/theme/presets.ts', 'src/theme/tokens.ts',
  ]);
  expect(Object.values(result.metafile.outputs)[0]!.imports).toEqual([]);
});

it('supports each named preset, a plain color lookup and matching custom properties', () => {
  const presets = { slateLight, slateDark, accessibleLight, accessibleDark };
  for (const name of Object.keys(presets) as ThemePresetName[]) {
    const base = themePresets[name];
    expect(base).toBe(presets[name]);
    const chosen = mergeTokens(base, { colors: accentColors('brand', '#085', 'dark') });
    expect(chosen.colors.brand).toBe('#008855');
    expect(chosen.colors.groupBlue).toBe(base.colors.groupBlue);
    expect(tokensToCSSVars(chosen)[TOKEN_VARS.colors.brand]).toBe(chosen.colors.brand);
    expect(base.colors.brand).not.toBe(chosen.colors.brand);
  }
});

it('lets a grouped chart read just its ordered palette from the core theme', () => {
  expect(Object.isFrozen(GROUP_TOKEN_VARS)).toBe(true);
  const palette = Object.entries(TOKEN_VARS.colors).filter(([key]) => key.startsWith('group'));
  expect(palette).toHaveLength(8);
  expect(Object.entries(GROUP_TOKEN_VARS)).toEqual(palette);
});
