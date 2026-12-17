// Keep explicit names at the external boundary. A nested star re-export can
// disappear when the compatibility entry is split into shared ESM chunks.
export {
  GROUP_TOKEN_VARS, TOKEN_VARS, FOLLOWING_TOKENS, tokensToCSSVars, mergeTokens,
  type ThemeTokens, type CompleteThemeTokens, type ThemeVars, type TokenGroup,
  slateLight, slateDark, accessibleLight, accessibleDark, themePresets, type ThemePresetName,
  accentColors, type AccentRole, type ThemeMode,
} from 'vizfootprint/theme';
export { VizTheme } from './VizTheme.js';
export type { VizThemeProps } from './VizTheme.js';
