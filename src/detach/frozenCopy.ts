import { deepFreeze, isPlainContainer } from './deepFreeze.js';

/**
 * Both ways of the detach law in one (see ./README.md): a copy that is frozen to the bottom, for code that may read a value and
 * must not change it, while its owner goes on using the original. One that nobody can change any more is handed out as it is.
 */
export function frozenCopy<T>(value: T): T {
  return isFrozenToTheBottom(value) ? value : deepFreeze(structuredClone(value));
}

/** Objects that were found frozen to the bottom. That never ends, so once is enough. */
const found = new WeakSet<object>();

/**
 * Can nobody change this value, at any depth? `Object.isFrozen` answers for the outermost object only. A getter, a function and
 * an instance of a class may answer otherwise the next time, so what holds one is not.
 */
export function isFrozenToTheBottom(value: unknown): boolean {
  const pending: unknown[] = [value];
  const seen = new Set<object>();
  for (let one = pending.pop(); one !== undefined || pending.length > 0; one = pending.pop()) {
    if (typeof one === 'function') return false;
    if (one === null || typeof one !== 'object' || found.has(one) || seen.has(one)) continue;
    if (!isPlainContainer(one) || !Object.isFrozen(one)) return false;
    seen.add(one);
    for (const name of Reflect.ownKeys(one)) {
      const part = Object.getOwnPropertyDescriptor(one, name)!;
      if (part.get !== undefined) return false;
      pending.push(part.value);
    }
  }
  if (value !== null && typeof value === 'object') found.add(value);
  return true;
}
