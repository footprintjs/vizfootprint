import { createContext, useContext } from 'react';
import { TOKEN_VARS, type ThemeVars } from 'vizfootprint/theme';

/** Layout estimates need the same multiplier during server and browser render.
 * Arbitrary CSS expressions have no numeric value until the browser resolves them. */
export const TextScale = createContext(1);

export function useTextScale(override?: string): number {
  return numericScale(override, useContext(TextScale));
}

/** A renderer receives flat custom properties and starts a new theme root. */
export function rendererTextScale(theme: ThemeVars): number {
  return numericScale(theme[TOKEN_VARS.typography.scale], 1);
}

function numericScale(override: string | undefined, inherited: number): number {
  const scale = Number(override);
  return Number.isFinite(scale) && scale > 0 ? scale : inherited;
}
