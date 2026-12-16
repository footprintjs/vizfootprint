/**
 * A LAYOUT EFFECT THAT IS SILENT ON A SERVER. In a browser it is React's
 * `useLayoutEffect`: it runs before the picture is painted. A server has no
 * layout and paints nothing, so there it is `useEffect`, which React leaves
 * out without a word; React 18 prints a warning for each `useLayoutEffect` it
 * meets there, about ten for one chart. Every layout effect in this package
 * goes through here (`./useIsomorphicLayoutEffect.test.tsx` holds that).
 */
import { useEffect, useLayoutEffect } from 'react';

export const useIsomorphicLayoutEffect = typeof document === 'undefined' ? useEffect : useLayoutEffect;
