/** Own data only. Reading a descriptor never evaluates its getter. */
export function ownData(input: unknown, key: PropertyKey): unknown {
  if (input === null || typeof input !== 'object') return undefined;
  const property = Object.getOwnPropertyDescriptor(input, key);
  return property && 'value' in property ? property.value : undefined;
}

/** Passed to a synchronous mapper so no foreign iterator can run. */
export function projectRows<T>(input: unknown, project: (row: unknown) => T | undefined): T[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const count = ownData(input, 'length');
  // Even an empty string plus its JSON delimiter would use at least two bytes.
  // The final byte check still measures the complete envelope.
  if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0 || count > 4096) return undefined;
  const rows: T[] = [];
  for (let index = 0; index < count; index++) {
    const row = project(ownData(input, index));
    if (row === undefined) return undefined;
    rows.push(row);
  }
  return rows;
}

export function plainArgs(input: unknown): input is object {
  if (input === null || typeof input !== 'object') return false;
  const prototype: unknown = Object.getPrototypeOf(input);
  return prototype === Object.prototype || prototype === null;
}
