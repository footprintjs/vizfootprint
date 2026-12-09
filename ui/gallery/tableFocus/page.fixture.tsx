import { useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { VizTable, type TableRow } from '../../src/charts/VizTable.js';

/** Six rows, r1 to r6, in the order given. */
const ALL: readonly TableRow[] = Array.from({ length: 6 }, (_, i) => ({ id: `r${String(i + 1)}`, price: (i + 1) * 10 }));

/** The host's own setter: an ordinary state update, as a host's data arriving is (no act, no flushSync). */
let setIds: ((ids: readonly string[]) => void) | undefined;

/** A host that owns the table's rows and changes them when told. */
function Host(): JSX.Element {
  const [ids, set] = useState<readonly string[]>(ALL.map((row) => String(row['id'])));
  setIds = set;
  return (
    <>
      <button type="button" id="before">before the table</button>
      {/* the host's order: no header sort, so the rows stay in the order given */}
      <VizTable data={ALL.filter((row) => ids.includes(String(row['id'])))} columns={['price']} sort={null} />
      <button type="button" id="after">after the table</button>
    </>
  );
}

let root: Root | undefined;

/** Mounts the host with all six rows. */
export function mount(): void {
  root?.unmount();
  root = createRoot(document.querySelector('main')!);
  root.render(<Host />);
}

/** The host keeps only these rows (in r1…r6 order). */
export function keep(ids: readonly string[]): void {
  setIds?.(ids);
}
