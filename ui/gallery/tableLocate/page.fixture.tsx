import { createRoot, type Root } from 'react-dom/client';
import { VizTable, type TableRow } from '../../src/charts/VizTable.js';
import { locatePort, type Place } from '../../src/contract/locate.js';
import type { ChartEmission } from '../../src/index.js';

/** Twelve columns of made-up numbers, 30 rows, r1 to r30: a table far wider and taller than its frame. */
const COLUMNS: readonly string[] = Array.from({ length: 12 }, (_, i) => `c${String(i + 1)}`);
const ROWS: readonly TableRow[] = Array.from({ length: 30 }, (_, r) => ({ id: `r${String(r + 1)}`, ...Object.fromEntries(COLUMNS.map((c, i) => [c, (r + 1) * 100 + i])) }));

const port = locatePort();
/** What a press on the table landed, newest last. */
export const emitted: ChartEmission[] = [];
let root: Root | undefined;

/** Mounts the table: 360 × 220 px, one port. */
export function mount(): void {
  root?.unmount();
  emitted.length = 0;
  root = createRoot(document.querySelector('main')!);
  root.render(<VizTable data={ROWS} columns={COLUMNS} sort={null} width={360} height={220} locate={port} onEmit={(e) => emitted.push(e)} />);
}

/** Where row `id` is, as the port answers it: a pure read, nothing moves. */
export function locate(id: string): Place {
  return port.locate({ kind: 'mark', mark: { by: 'row', id } });
}

/** The port's separate step that brings row `id` into the frame's view (what the pointer runs before its first ask). */
export function reveal(id: string): void {
  port.reveal!({ kind: 'mark', mark: { by: 'row', id } });
}
