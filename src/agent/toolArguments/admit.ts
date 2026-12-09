/**
 * `admit(schema, raw)`: the arguments of one call, held to the names the tool's
 * input schema lists. It answers one question, "is every argument listed?",
 * and nothing else: types, `required`, enums and per-verb rules stay with each
 * tool's own checks.
 *
 * The arguments of a call are the OWN ENUMERABLE STRING KEYS of one plain
 * object, which is what would cross a wire as JSON. An inherited name, a
 * non-enumerable property and a symbol key are not arguments: they are never
 * read and never handed on.
 *
 * ONE CALLER READS SOMETHING ELSE: a value a host's own function answered,
 * which never crossed a wire (`../attention/read.ts`). There a property that
 * is not enumerable is still data the host handed over, and to pass it by
 * would be to read the answer as a shape it does not have. Such a caller asks
 * for every own string key (`names: 'own'`); an inherited name and a symbol
 * key are still not read.
 *
 * What is admitted is a NEW plain object holding only what was read here, so
 * the tool that runs next cannot meet a getter, a Proxy trap or a prototype.
 * A value under a listed name is handed on as it is, except where the schema
 * holds that value to its own listed names (see `walked`).
 */

/** Why a call's arguments were not admitted. `names` and `name` are the caller's own strings: bound them before printing. */
export type Refused =
  /** The arguments, or an object the schema lists names for, are not one plain object. `received` is an authored word. */
  | { readonly why: 'not-plain'; readonly at: readonly string[]; readonly received: string }
  /** Names the schema does not list at `at`. `takes` is the schema's own list there. */
  | { readonly why: 'unlisted'; readonly at: readonly string[]; readonly names: readonly string[]; readonly takes: readonly string[] }
  /** A property that holds no plain value (a getter, for example), or reading that threw (`name` absent). */
  | { readonly why: 'unreadable'; readonly at: readonly string[]; readonly name?: string };

export type Admitted = { readonly args: Record<string, unknown> } | { readonly refused: Refused };

/** Which own string keys of a value are read: the enumerable ones (the arguments of a call), or every one (a host's own answer). */
export type NamesRead = 'enumerable' | 'own';

type Properties = Record<string, unknown>;

/** The part of one schema node this walker reads: the names it lists, and whether it says no others are taken. */
interface Node {
  readonly properties: Properties;
  readonly closed: boolean;
  /** Whether the node's `type` lists `null`: a closed object that does not is no place for `null`. */
  readonly nullable: boolean;
}

const OPEN: Node = { properties: {}, closed: false, nullable: true };

function plainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  // No prototype, or a prototype that has none itself. `Object.prototype` is one, in this realm
  // and in any other (a `vm` context, an iframe), where JSON is parsed into plain objects too.
  // A prototype made with `Object.create(null)` is another: served, and its names are not read.
  return prototype === null || Object.getPrototypeOf(prototype) === null;
}

/**
 * The node to hold a value to, or `undefined` when neither this node nor a
 * listed name below it states `additionalProperties: false`.
 *
 * "Listed" has one plain answer only for `properties`. A node that also has
 * `patternProperties` is left to its own check, and nothing is read under
 * `oneOf`, `anyOf`, `allOf`, `not`, `items` or `$ref`: `places.test.mjs` fails
 * when a served schema states a closed object in a place this does not reach.
 */
export function walked(schema: unknown): Node | undefined {
  if (!plainObject(schema)) return undefined;
  const properties = plainObject(schema['properties']) ? schema['properties'] : {};
  const closed = schema['additionalProperties'] === false && schema['patternProperties'] === undefined;
  const type = schema['type'];
  const nullable = type === 'null' || (Array.isArray(type) && type.includes('null'));
  if (closed || Object.keys(properties).some((name) => walked(properties[name]) !== undefined)) return { properties, closed, nullable };
  return undefined;
}

/** What `value` is, in the library's own words (never the value itself). */
function received(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'an array';
  return typeof value === 'object' ? 'an object that is not a plain object' : `a ${typeof value}`;
}

function hold(node: Node, value: Record<string, unknown>, at: readonly string[], read: NamesRead): Admitted {
  const names = read === 'own' ? Object.getOwnPropertyNames(value) : Object.keys(value);
  if (node.closed) {
    const unlisted = names.filter((name) => !Object.hasOwn(node.properties, name));
    if (unlisted.length > 0) return { refused: { why: 'unlisted', at, names: unlisted, takes: Object.keys(node.properties) } };
  }
  const args: Record<string, unknown> = {};
  for (const name of names) {
    const property = Object.getOwnPropertyDescriptor(value, name);
    if (property === undefined || !('value' in property)) return { refused: { why: 'unreadable', at, name } };
    let admitted: unknown = property.value;
    const below = Object.hasOwn(node.properties, name) ? walked(node.properties[name]) : undefined;
    // A closed object does not admit `null` unless its `type` lists it: `null` is not "no argument"
    // (that is leaving the name out), and a tool reading the object's names from it would throw.
    if (below !== undefined && below.closed && !below.nullable && admitted === null) return { refused: { why: 'not-plain', at: [...at, name], received: 'null' } };
    // Below the top, only an object is held to listed names: a string or an array where the
    // schema wants an object is a wrong TYPE, which is the tool's own check to refuse.
    if (below !== undefined && admitted !== null && typeof admitted === 'object' && !Array.isArray(admitted)) {
      const path = [...at, name];
      if (!plainObject(admitted)) return { refused: { why: 'not-plain', at: path, received: received(admitted) } };
      const inner = hold(below, admitted, path, read);
      if ('refused' in inner) return inner;
      admitted = inner.args;
    }
    Object.defineProperty(args, name, { value: admitted, enumerable: true, writable: true, configurable: true });
  }
  return { args };
}

/**
 * Hold `raw` to the names `schema` lists. `undefined` is a call with no arguments. Never throws.
 * `names` is `'enumerable'` unless the caller says otherwise (see the file header).
 */
export function admit(schema: unknown, raw: unknown, names: NamesRead = 'enumerable'): Admitted {
  try {
    const value = raw === undefined ? {} : raw;
    if (!plainObject(value)) return { refused: { why: 'not-plain', at: [], received: received(value) } };
    return hold(walked(schema) ?? OPEN, value, [], names);
  } catch {
    // Only reading the caller's value can throw here: a Proxy trap, or a revoked Proxy.
    return { refused: { why: 'unreadable', at: [] } };
  }
}
