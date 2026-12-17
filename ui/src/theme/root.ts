import type { CSSProperties } from 'react';
import { tokensToCSSVars, type ThemeMode, type ThemeTokens } from 'vizfootprint/theme';

/** Both HTML roots inherit omitted tokens. Explicit host styles take precedence. */
export function themeRoot(tokens?: ThemeTokens, mode?: ThemeMode, style?: CSSProperties) {
  return {
    style: { ...tokensToCSSVars(tokens), ...style } as CSSProperties,
    'data-theme': mode,
  };
}
