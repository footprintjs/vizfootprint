import { locatePort, type LocatePort } from '../contract/locate.js';

/**
 * One registry per authorized dashboard mount. Use the same exact address
 * for the chart's locate prop and its pointer lookup, including any layer.
 * An unknown view never allocates a port.
 */
export function createViewLocators(addresses: readonly string[]): ReadonlyMap<string, LocatePort> {
  const ports = new Map<string, LocatePort>();
  for (const address of addresses) {
    if (!address || ports.has(address)) throw Error('Each chart needs a distinct nonempty view address.');
    ports.set(address, locatePort());
  }
  return ports;
}
