import { contentName } from '../name/index.js';
import { check } from './input.js';

/**
 * Durable hosts map each digest to a stable opaque token in an authorized
 * store. The input is private. Never put that input in the saved document.
 */
export type ConversationIdentity = (domain: 'panel' | 'snapshot', digest: string) => string;

// The default only has to survive a JSON round trip in this runtime.
// The random namespace stays out of exported state. No registry holds rows.
let runtime: string | undefined;
function local(domain: string, digest: string) {
  runtime ??= crypto.randomUUID();
  return contentName('data', [runtime, domain, digest]).slice(-64);
}

export function identity(domain: 'panel' | 'snapshot', value: unknown, issue: ConversationIdentity = local) {
  const digest = contentName('data', [domain, value]);
  const token = issue(domain, digest);
  check(typeof token === 'string' && /^[a-zA-Z0-9_-]{16,128}$/.test(token) && token !== digest.slice(-64),
    'Supply a private opaque identity for this result.');
  return domain + ':' + token;
}
