import type { UpdateOutcome } from './bind.js';

// Only an enrolled push installs a fresh React ref. Even an identical update must commit this ref.
const refs = new WeakMap<Element, (node: Element | null) => void>();
export function paintReceiptRef(element: Element) { return refs.get(element); }

export function withPaintReceipt(element: Element, push: () => UpdateOutcome): UpdateOutcome {
  let committed = false;
  refs.set(element, node => { committed = node !== null; });
  try {
    const result = push();
    if (result.ok && !committed) throw new Error('The stock chart has not committed this paint.');
    return result;
  } finally {
    refs.delete(element);
  }
}
