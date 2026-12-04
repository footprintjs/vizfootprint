import { asUint8Array, type ObserveNamedBytes } from '../name/index.js';
import { inlineResourceVersion } from '../source/inline.js';
import type { ResourceSnapshot, SourceVia } from '../source/index.js';
import type { DashboardDef } from './types.js';
import { DashboardDefError } from './validate.js';

function holds(expected: Uint8Array, value: unknown): boolean {
  const view = asUint8Array(value);
  return view instanceof Uint8Array && view.length === expected.length && expected.every((byte, i) => byte === view[i]);
}

interface AdmittedInlineBytes {
  readonly name: string;
  readonly body: Uint8Array;
  readonly version: string;
}

/** Keep the byte ranges the revision actually read until every awaited source has landed. */
export class AsyncResourceBytes {
  private readonly admitted: AdmittedInlineBytes[] = [];
  private readonly named = new Map<string, Uint8Array>();

  readonly remember: ObserveNamedBytes = (path, bytes) => {
    const [root, name, field] = path;
    if (path.length === 3 && root === 'resources' && typeof name === 'string' && field === 'at') this.named.set(name, bytes);
  };

  admit(name: string, via: SourceVia, snapshot: ResourceSnapshot): void {
    if (via === 'inline' && snapshot.format === 'bytes') {
      this.admitted.push({ name, body: snapshot.body, version: snapshot.version });
    }
  }

  verify(def: DashboardDef): void {
    // Read every declaration before comparing any view. Membership comes from the original open.
    const reads = this.admitted.map(entry => ({ ...entry, declared: def.resources![entry.name]!.at }));
    for (const { name, declared, body, version } of reads) {
      const expected = this.named.get(name);
      if (expected === undefined) throw new DashboardDefError([`resources[${JSON.stringify(name)}]: the revision did not name the inline bytes — declare the resource as plain data`]);
      if (!holds(expected, declared) || !holds(expected, body) ||
          inlineResourceVersion({ format: 'bytes', body: expected }) !== version) {
        throw new DashboardDefError([`resources[${JSON.stringify(name)}]: the inline bytes changed or became unavailable during the build — build again with a stable byte view`]);
      }
    }
  }
}
