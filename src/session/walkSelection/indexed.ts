/** Read one own entry of the immutable native IDs. */
export function readWalkId(ids: readonly unknown[], index: number): unknown {
  return Object.getOwnPropertyDescriptor(ids, index)?.value;
}
