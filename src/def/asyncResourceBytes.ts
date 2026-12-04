import { asUint8Array, type ObserveNamedBytes } from '../name/index.js';
import { inlineResourceVersion } from '../source/inline.js';
import type { ResourceSnapshot } from '../source/index.js';
import type { DashboardDef } from './types.js';
import { DashboardDefError } from './validate.js';

function holds(expected: Uint8Array, value: unknown): boolean {
  const view = asUint8Array(value);
  return view instanceof Uint8Array && view.length === expected.length && expected.every((byte, i) => byte === view[i]);
}

/** Keep the byte ranges the revision actually read until every awaited source has landed. */
export class AsyncResourceBytes {
  private readonly named = new Map<string, Uint8Array>();

  readonly remember: ObserveNamedBytes = (path, bytes) => {
    const [root, name, field] = path;
    if (path.length === 3 && root === 'resources' && typeof name === 'string' && field === 'at') this.named.set(name, bytes);
  };

  verify(bodies: ReadonlyMap<string, ResourceSnapshot>, def: DashboardDef): void {
    for (const [name, snapshot] of bodies) {
      const decl = def.resources![name]!;
      if (decl.via !== 'inline' || snapshot.format !== 'bytes') continue;
      const expected = this.named.get(name);
      if (expected === undefined) throw new DashboardDefError([`resources[${JSON.stringify(name)}]: the revision did not name the inline bytes — declare the resource as plain data`]);
      if (!holds(expected, decl.at) || !holds(expected, snapshot.body) ||
          inlineResourceVersion({ format: 'bytes', body: expected }) !== snapshot.version) {
        throw new DashboardDefError([`resources[${JSON.stringify(name)}]: the inline bytes changed or became unavailable during the build — build again with a stable byte view`]);
      }
    }
  }
}
