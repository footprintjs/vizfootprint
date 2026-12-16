/**
 * A LAYOUT EFFECT THAT IS SILENT ON A SERVER. In a browser it is React's
 * `useLayoutEffect`. A server has no layout, so there it is `useEffect`, which
 * React leaves out without a word; React 18 prints a warning for each
 * `useLayoutEffect` it meets there. Every layout effect in this package goes
 * through here, as the component library's go through its own.
 */
import { useEffect, useLayoutEffect } from 'react';

export const useIsomorphicLayoutEffect = typeof document === 'undefined' ? useEffect : useLayoutEffect;
