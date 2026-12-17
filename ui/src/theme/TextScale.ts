import { createContext, useContext } from 'react';

/** Layout estimates need the same multiplier during server and browser render.
 * Arbitrary CSS expressions have no numeric value until the browser resolves them. */
export const TextScale = createContext(1);

export function useTextScale(override?: string): number {
  return numericScale(override, useContext(TextScale));
}

export function numericScale(override: string | undefined, inherited: number): number {
  const scale = Number(override);
  return Number.isFinite(scale) && scale > 0 ? scale : inherited;
}
