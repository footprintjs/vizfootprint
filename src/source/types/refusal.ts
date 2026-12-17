import type { SourceCapabilities, SourceVia } from './source.js';

/** A source's refusal: a sentence a program can branch on. */
/**
 * The closed vocabulary of source refusals — the reason a caller can branch on.
 * `no-adapter`: no carrier for the via · `malformed`: the locator or the payload
 * is not what the format needs · `unavailable`: the place exists but did not
 * answer with data (a missing file, a 404, a 500) · `unauthorized`: 401 / 403 ·
 * `disconnected`: no connection at all · `timeout`: no answer in time ·
 * `cancelled`: the caller's signal aborted · `too-large`: the body exceeds the
 * carrier's byte cap · `no-live` / `no-pushdown`: a capability the adapter
 * declared false was relied on anyway.
 *
 * ONE vocabulary for tables AND resources — a resource fails the same ways a
 * table's bytes do, so a second list would be a second thing to keep in step.
 * What a RESOURCE narrows is which entries can ever be reached: `malformed` is
 * the LOCATOR only (an `at` that is not a URL, an inline payload that is not the
 * declared shape), never the payload, because nothing is decoded and a body has
 * no shape to contradict.
 *
 * …UNLESS A COMPUTATION DECLARED ONE. A fold read is the one place a resource's
 * BYTES can be `malformed`, and both halves are the declaration's own doing: a
 * declaration that is not one (a nameless fold, a `head` with no bound) and a
 * declared head the body could not satisfy (`./fold/README.md`). The narrowing
 * above still holds for a landing, which decodes nothing.
 */
export const SOURCE_REFUSALS = ['no-adapter', 'malformed', 'unavailable', 'unauthorized', 'disconnected', 'timeout', 'cancelled', 'too-large', 'no-live', 'no-pushdown'] as const;
export type SourceRefusalReason = (typeof SOURCE_REFUSALS)[number];

/** What a caller gets if it ignores a capability the adapter declared false. */
export const CAPABILITY_REFUSALS = { live: 'no-live', pushdown: 'no-pushdown' } as const satisfies Record<keyof SourceCapabilities, SourceRefusalReason>;

/**
 * A refusal a carrier throws: a typed reason, the table and via it names, and
 * one sentence. `name` lives on the prototype (not an own field), so
 * `JSON.stringify` keeps the sentence; `toJSON` carries the typed fields too.
 */
export class SourceRefusal extends Error {
  constructor(
    readonly reason: SourceRefusalReason,
    message: string,
    readonly table: string,
    readonly via: SourceVia,
  ) {
    super(message);
  }
  toJSON(): { readonly name: 'SourceRefusal'; readonly reason: SourceRefusalReason; readonly message: string; readonly table: string; readonly via: SourceVia } {
    return { name: 'SourceRefusal', reason: this.reason, message: this.message, table: this.table, via: this.via };
  }
}
SourceRefusal.prototype.name = 'SourceRefusal';

/**
 * A refusal a carrier throws for a RESOURCE: the same typed reason from the same
 * vocabulary, naming the resource and the via.
 *
 * WHY it is its own class and not a {@link SourceRefusal} with the name in
 * `table`: `table` is a declared TABLE's name everywhere else it is read, and
 * putting a resource's name there would be the very category error the law
 * forbids — a resource is a declared source that is NOT a table. The
 * vocabulary is shared (one `SOURCE_REFUSALS`), the sentence shape is shared,
 * and {@link brandedAs} is the one brand test both checks ask.
 */
export class ResourceRefusal extends Error {
  constructor(
    readonly reason: SourceRefusalReason,
    message: string,
    readonly resource: string,
    readonly via: SourceVia,
  ) {
    super(message);
  }
  toJSON(): { readonly name: 'ResourceRefusal'; readonly reason: SourceRefusalReason; readonly message: string; readonly resource: string; readonly via: SourceVia } {
    return { name: 'ResourceRefusal', reason: this.reason, message: this.message, resource: this.resource, via: this.via };
  }
}
ResourceRefusal.prototype.name = 'ResourceRefusal';

/** The brand both refusal checks ask: the class's own `name` plus a reason from the shared vocabulary. */
const brandedAs = (e: unknown, name: string): boolean =>
  typeof e === 'object' && e !== null && (e as { name?: unknown }).name === name && (SOURCE_REFUSALS as readonly unknown[]).includes((e as { reason?: unknown }).reason);

/** A brand check, not only `instanceof`: a refusal from a second copy of this module, another realm, or a structured clone still reads as one. */
export const isSourceRefusal = (e: unknown): e is SourceRefusal => e instanceof SourceRefusal || brandedAs(e, 'SourceRefusal');

/** The resource twin of {@link isSourceRefusal}, on the same brand. */
export const isResourceRefusal = (e: unknown): e is ResourceRefusal => e instanceof ResourceRefusal || brandedAs(e, 'ResourceRefusal');

export interface SourceRejection {
  readonly rejected: string;
}
