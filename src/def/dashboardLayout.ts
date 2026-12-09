/**
 * THE ADDRESS OF THE DASHBOARD'S ARRANGEMENT. The cockpit's layout notes
 * (`preset`, `focus`, `order`) land under this one synthetic identity as
 * `navigate` acts (`../branches/fold.ts`, `LAYOUT_VIEW_PREFIX`). The agent's
 * `open` tool writes it and the pointer places it, so it has one owner.
 */
import { LAYOUT_VIEW_PREFIX } from '../branches/index.js';

export const DASHBOARD_LAYOUT = `${LAYOUT_VIEW_PREFIX}dashboard` as const;
