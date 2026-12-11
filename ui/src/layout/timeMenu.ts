import { createContext } from 'react';

/** A bar can place overflow in an existing cockpit menu. Its slot mounts when the menu opens. */
export const TimeMenu = createContext<{ slot: HTMLElement | null; close: () => void } | undefined>(undefined);
