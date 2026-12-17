import {
  type SourceDecl,
  type SourceAdapter,
  type SourceSnapshot,
  openSource,
  isUnchanged,
  SourceRefusal,
  isSourceRefusal,
  type ResourceDecl,
  type ResourceProgressObserver,
  type SourceVia,
  type ResourceSnapshot,
  isResourceRefusal,
} from '../../source/index.js';
import { DashboardDefError } from '../validate.js';
import { openResourceVia } from '../../source/open.js';

/** Open, snapshot, close — and turn what the carrier refused into a def problem. */
export async function readSource(decl: SourceDecl, table: string, adapters: readonly SourceAdapter[]): Promise<SourceSnapshot> {
  try {
    const handle = await openSource(decl, table, adapters);
    try {
      const snap = await handle.snapshot();
      /* v8 ignore next -- a snapshot asked without sinceVersion never answers unchanged; the guard keeps the type honest */
      if (isUnchanged(snap)) throw new SourceRefusal('malformed', `table "${table}": the carrier answered "unchanged" to a first read`, table, decl.via);
      return snap;
    } finally {
      await handle.close();
    }
  } catch (e) {
    // the carrier's typed reason rides the def error, so a host can tell a timeout from a malformed payload
    throw new DashboardDefError([`data["${table}"].source: ${e instanceof Error ? e.message : String(e)}`], isSourceRefusal(e) ? e.reason : undefined);
  }
}

/**
 * Open the resource through one chosen carrier and retain that carrier with its first snapshot.
 * The unconditional read has no held version. The adapter's refusal becomes a definition error.
 */
export async function readResource(decl: ResourceDecl, name: string, adapters: readonly SourceAdapter[], onProgress?: ResourceProgressObserver): Promise<{ via: SourceVia; snapshot: ResourceSnapshot }> {
  try {
    const via = decl.via;
    const handle = await openResourceVia(via, decl, name, adapters);
    try {
      // with no observer the read is asked for exactly as it always was — no options object at all
      const snapshot = onProgress === undefined ? await handle.snapshot() : await handle.snapshot({ onProgress });
      return { via, snapshot };
    } finally {
      await handle.close();
    }
  } catch (e) {
    // the carrier's typed reason rides the def error, exactly as a table's does
    throw new DashboardDefError([`resources["${name}"]: ${e instanceof Error ? e.message : String(e)}`], isResourceRefusal(e) ? e.reason : undefined);
  }
}
