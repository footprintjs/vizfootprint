import type { VizTool, VizToolResult, VizToolsPort } from '../agent/port.js';
import { createToolNameMap, type VizToolNameStyle } from '../agent/toolNames.js';
import { ownData } from './ownData.js';
import { BROWSER_REPLY_MAX_BYTES, routes, type VizBrowserRead } from './routes.js';

export type VizFrontendTool = VizTool & {
  execute(args: unknown): Promise<VizToolResult>;
};

export interface VizFrontendToolsOptions {
  /** Register one descriptor and optionally return its synchronous remover. */
  register(tool: VizFrontendTool): void | (() => void);
  /**
   * Current opaque grant for this port, reader and full fixed projection.
   * Replace it permanently on revocation or policy or recipient changes.
   */
  currentGrant(): object | undefined;
  /** Naming options the existing native port was built with. */
  source?: { namespace?: string; names?: VizToolNameStyle };
  only?: readonly VizBrowserRead[];
  signal?: AbortSignal;
}

export type { VizBrowserRead } from './routes.js';

const defaults = ['whats_here', 'paths'] as const;
/** What the registration uses of a port: its tool list and `call`. A host's own port object needs no `prepare` here. */
type CallingPort = Pick<VizToolsPort, 'tools' | 'call'>;
const unavailable = (): VizToolResult => ({ ok: false, reason: 'unavailable' });

function plan(port: CallingPort, { only = defaults, source }: VizFrontendToolsOptions) {
  const { namespace = 'viz', names = 'dotted' } = source ?? {};
  if (typeof namespace !== 'string' || !namespace || (names !== 'dotted' && names !== 'api-safe')) throw new RangeError('Invalid Viz source naming.');
  if (only.length === 0 || new Set(only).size !== only.length ||
      only.some(key => !Object.hasOwn(routes, key))) throw new RangeError('Invalid Viz browser read list.');
  const selected = only.map(name => ({ name }));
  const nativeNames = createToolNameMap(namespace, names, selected);
  const pageNames = createToolNameMap(namespace, 'api-safe', selected);
  const advertised = port.tools().map(tool => tool.name);
  return only.map(key => {
    const canonical = namespace + '.' + key;
    const native = nativeNames.encode(canonical);
    if (advertised.filter(name => name === native).length !== 1) {
      throw new TypeError('Missing or duplicate native Viz tool: ' + native);
    }
    return { route: routes[key], native, name: pageNames.encode(canonical) };
  });
}

function remove(cleanup: () => void): void {
  try {
    cleanup();
  } catch {
    // Cleanup is foreign. The registration is closed before calling it.
  }
}

/** Register the two supported reads on an existing browser-side port. */
export function registerVizFrontendTools(
  port: CallingPort,
  options: VizFrontendToolsOptions,
): { dispose(): void } {
  const { signal } = options;
  const cleanups: (() => void)[] = [];
  let state: 'installing' | 'active' | 'closed' = 'installing';
  function dispose(): void {
    if (state === 'closed') return;
    state = 'closed';
    signal?.removeEventListener('abort', dispose);
    for (const cleanup of cleanups.splice(0).reverse()) remove(cleanup);
  }
  const registration = { dispose };
  if (signal?.aborted) {
    dispose();
    return registration;
  }

  const readGrant = options.currentGrant.bind(options);
  const register = options.register.bind(options);
  const call = port.call.bind(port);
  const tools = plan(port, options);
  signal?.addEventListener('abort', dispose, { once: true });

  // Read authority in a callback, then read our state. The callback can
  // synchronously revoke this very registration and still return the old grant.
  const isOpen = (): boolean => state !== 'closed' && signal?.aborted !== true;
  const grant = (): object | undefined => {
    try {
      return readGrant();
    } catch {
      return undefined;
    }
  };
  const enrolled = grant();
  if (!enrolled || !isOpen()) {
    dispose();
    return registration;
  }
  const authorized = (): boolean => {
    if (state !== 'active') return false;
    const current = grant();
    return isOpen() && current === enrolled;
  };

  try {
    for (const { route, name, native } of tools) {
      const cleanup = register({
        name,
        description: route.description,
        inputSchema: route.schema(),
        async execute(input) {
          try {
            const args = route.args(input);
            if (!args || !authorized()) return unavailable();
            const result = await call(native, args);
            if (!authorized() || ownData(result, 'ok') !== true) return unavailable();
            const reply = route.project(result);
            if (!reply || new TextEncoder().encode(JSON.stringify(reply)).byteLength > BROWSER_REPLY_MAX_BYTES ||
                !authorized()) return unavailable();
            return reply;
          } catch {
            return unavailable();
          }
        },
      });
      if (!isOpen()) {
        if (cleanup) remove(cleanup);
        dispose();
        return registration;
      }
      if (cleanup) cleanups.push(cleanup);
    }
    const current = grant();
    if (isOpen() && current === enrolled) state = 'active';
    else dispose();
    return registration;
  } catch (error) {
    dispose();
    throw error;
  }
}
