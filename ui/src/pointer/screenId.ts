/** Fresh, opaque identity for one local screen read or action. */
export function screenId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}
