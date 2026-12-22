import { contentName } from '../name/index.js';
import { check } from './input.js';

/**
 * Durable hosts map each digest to a stable opaque token in an authorized
 * store. The input is private. Never put that input in the saved document.
 */
export type ConversationIdentity = (domain: 'panel' | 'snapshot', digest: string) => string;

// The default only has to survive a JSON round trip in this page load.
// The random name stays out of exported state. No registry holds rows.
// Each token says which page load made it. The mark is a hash of the random
// name, so it names the load without giving the name away.
const hash = (value: unknown) => contentName('data', value).slice(-64);
let load: { readonly name: string; readonly mark: string } | undefined;
function thisLoad() {
  if (!load) {
    const name = crypto.randomUUID();
    load = { name, mark: hash([name]).slice(0, 16) };
  }
  return load;
}
function local(domain: string, digest: string) {
  const { name, mark } = thisLoad();
  return `local-${mark}-${hash([name, domain, digest])}`;
}

const markOf = (token: string | null) => token && /^[a-z]+:local-([0-9a-f]{16})-[0-9a-f]{64}$/.exec(token)?.[1];

/**
 * Were these names made by another page load? They cannot be compared with
 * names made here. A host's own token, or one saved before the mark existed,
 * answers false. So does a pair whose two marks differ.
 */
export function fromAnotherLoad({ id, snapshot }: { readonly id: string | null; readonly snapshot: string | null }): boolean {
  const mark = markOf(id);
  return !!mark && mark === markOf(snapshot) && mark !== thisLoad().mark;
}

export function identity(domain: 'panel' | 'snapshot', value: unknown, issue: ConversationIdentity = local) {
  const digest = contentName('data', [domain, value]);
  const token = issue(domain, digest);
  // Refusing the plain digest guards against a slip: a host that hands its input back.
  // It is no privacy check. A token that hides the digest in another form passes.
  check(typeof token === 'string' && /^[a-zA-Z0-9_-]{16,128}$/.test(token) && token !== digest.slice(-64),
    'Supply a private opaque identity for this result.');
  return domain + ':' + token;
}
