import { createContext } from 'react';
import type { DashboardContext } from 'vizfootprint/ui';

/** The context of the example on screen, for a block that reads it directly. */
export const ContextOf = createContext<DashboardContext | null>(null);
