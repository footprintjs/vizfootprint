# Tool arguments

A tool takes only the arguments it lists.

Every input schema a menu serves says `additionalProperties: false`. That is a
promise to the model that reads the menu, and to a host that decides which
tools a model may call without asking a person. Before this folder the agent
port did not keep it: an argument a tool does not list was ignored, and two
tools (`fork`, `bookmark`) spread the caller's arguments into a `dispatch`, so
a `verb` among them chose the act. A host that asked a person to approve each
`viz.dispatch` and let `viz.bookmark` through could be made to land a
selection.

```ts
await port.call('viz.bookmark', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', label: 'x' });
// { ok: false, reason: 'PAYLOAD_INVALID', detail:
//   'viz.bookmark does not take the arguments "verb", "viewId", "field", "value". ' +
//   'It takes only: label, intent. The call was refused and nothing was changed.' }
```

The call is refused whole. It is never obeyed, and the argument is never
dropped in silence: the caller is told its argument had no effect.

| File | Owns |
|---|---|
| `admit.ts` | `admit(schema, raw, names?)`: the walker. It holds a value to the names a schema lists and hands back a new plain object, or says why not. |
| `refusal.ts` | `refusalSentence(tool, refused)`: the words, and their two bounds. |
| `admission.ts` | `argumentAdmission(served)`: one port's admission, built from the tool list that port's menu is cloned from. |
| `strings.ts` | `admitStrings(value, most)`: a list of texts read as data, at most `most` of them. |

## The rule

- **One owner of the names.** `vizAsTools` builds the admission from the same
  tool list `tools()` clones, so the names are the ones the menu lists on that
  port. `after` and `max` are arguments of `paths` only where `pathEventPaging`
  is on. This folder holds no list of its own. Editing the menu a caller was
  handed changes nothing: it is a copy.
- **What an argument is.** The own enumerable string keys of one plain object,
  which is what would cross a wire as JSON. `undefined` is a call with no
  arguments. A plain object has no prototype, or a prototype that has none
  itself. `Object.prototype` is such a prototype, in this realm and in any
  other, so an object parsed from JSON in a `vm` context or an iframe is
  served. So is an object whose prototype was made with `Object.create(null)`:
  it is served, and the names on that prototype are not read. `null`, an
  array, a string, a number and any object whose prototype has a prototype of
  its own (an instance of a `class`, a `Map`, a `Date`, an object made with
  `Object.create({})`) are refused in words. An inherited name, a
  non-enumerable property and a symbol key are not arguments: they are not
  read and not handed on.
- **A host's own answer is read whole.** One caller reads a value that never
  crossed a wire: what a host's `attention` function answered
  (`../attention/README.md`). It asks `admit(schema, value, 'own')`, and then
  every own string key is read, enumerable or not: a property the host hid
  from `Object.keys` is still data it handed over, and to pass it by would be
  to read the answer as a shape it does not have. An inherited name and a
  symbol key are still not read. A call's arguments are never read this way.
- **Names only.** The walker does not check a type, `required`, an enum or
  which verb an argument belongs to. Each tool keeps those checks.
- **Every depth the schema states it, through `properties`.** A closed object
  under a listed name is held to its own names, also when an open object stands
  between. Nothing is read under `oneOf`, `anyOf`, `allOf`, `not`, `items`,
  `$ref` or beside `patternProperties`: there "listed" is not one plain answer,
  so the walker does not guess. The default menu states no closed object below
  its top level; the optional `viz.rows` gesture tool does (`sort`).
  `places.test.mjs` fails when a served schema states one in a place the
  walker does not reach.
- **`null` is not a closed object.** Under a listed name whose schema is a
  closed object, `null` is refused in words (`not-plain`, received `null`)
  unless that schema's `type` lists `null`. Leaving the name out is how a call
  gives no such argument; a tool reading the object's names from `null` would
  throw. A number, a string or an array there is a wrong type, which the tool
  refuses in its own words.
- **Plain data comes out.** A tool gets a new object built from what was read
  here, so it meets no getter, no Proxy trap and no prototype. A getter under a
  listed name is refused without being run. `handedCopy.test.mjs` holds every
  route of every menu to it: a Proxy whose `get` trap throws or lies, or that
  serves a name it hides, behaves as the plain copy of its own data.
- **Names, not values: the known limit.** A value under a listed name is
  handed on as it was received where the schema lists no names for it. A
  getter inside `target` or `spec`, or a `record` of a shape `describe` does
  not expect, still makes its tool throw out of `call`.
  `knownLimit.test.mjs` pins two such calls for the task that fixes them.
- **Never throws.** A Proxy whose traps throw and a revoked Proxy are refused
  in words.
- **A list of texts is read the same way, by `admitStrings`.** `admit` hands
  a list under a listed name on as it received it. A reader that needs the
  texts asks `admitStrings(value, most)`: the length and each index are read
  once, from their own data descriptors, so no getter and no `get` trap runs;
  a hole, a getter or an entry that is not a string refuses the list whole;
  nothing past `most` is read, and `whole: false` says the list was longer.
  The first reader of it is not a tool: the answer of a host's `attention`
  function (`../attention/README.md`), read by `admit` and then this.

## The words

A refusal is the port's existing shape, `{ ok: false, reason: 'PAYLOAD_INVALID', detail }`.
It prints at most 5 of the caller's names, each quoted and cut at 60 UTF-16
code units, then a count of the rest, then the names the tool takes (the
schema's own words). So its length is bounded whatever the caller sent.

The caller's names are printed by the one owner of untrusted text in a
sentence, `../quoted.ts`, which the delta door uses too: no control character,
format character (a direction override, a zero-width mark) or line separator
of a name is printed as itself. Each is written as an escape (`\n`, `\uXXXX`), so a name cannot
break the line, hide text or reorder the sentence on a screen or in a log.

A refused call leaves nothing behind: no commit, no annotation, no bookmark,
no path event and no row in the gap ledger. The caller's names reach the reply
and nothing else. The identity check still runs first and still files its own
`guard-failed` row, as before.

## Tools that already refused keep their own words

| Tool | Its refusal | Why it is kept |
|---|---|---|
| `whats_here` on a port with `overviewMaxBytes` | `OVERVIEW_REPLY_UNAVAILABLE`, with its own sentence in `detail` for a caller whose grant stands, when the sentence fits the byte cap | every reply on that route must fit the byte cap, and a caller with no grant is told nothing |
| `whats_here` `{ of: ['acts'] }` on a port with `acts` | `{ status: 'unavailable' }` | the acts page says nothing about why |
| `paths` `{ action: 'events' }`, and `paths` with no own `action` value, on a port with `pathEventPaging` | `PATH_EVENTS_UNAVAILABLE`, with its own sentence in `detail` for a caller whose grant stands | a caller with no grant is told nothing |
| `selection_changes` | one fixed sentence | a host may forward `read()` without the port |
| the browser tools | `unavailable` | its own door with its own bound on bytes |
| the walk selection reader | `WALK_SELECTION_UNAVAILABLE` | the same |
| recent acts | `unavailable` | the same |
| point approval's `dispatch` | `POINT_APPROVAL_UNAVAILABLE` | it reads its names through `admit` and keeps its one answer |

The sentences of those two rows are written in `../overviewBudget/refusal.ts`,
and `../overviewBudget/README.md` ("A refusal says why") has the rule.

That is four routes of the agent port and four other doors. On a port with
`acts` or `pathEventPaging` the older page check reads the caller's object
before admission reads it again. An object that changes its answer between
the two reads (a Proxy with a `getOwnPropertyDescriptor` trap) can show each a
different listed value of the same tool. Reading once is part of the job
below.

Each of these but point approval holds its names in its own code, written
before this folder. `menu.test.mjs` sends every tool of every door one
unlisted argument and expects a refusal that changes nothing, and sends each
of these one call of listed arguments and expects it served. Reading their
names from the served schema too is a job of its own. It needs one decision
first: the checks on the agent port and in the browser tools also refuse a
symbol key and a non-enumerable property, which this folder does not count as
arguments.

## `dispatch`: which verb reads which argument

`dispatch` has one schema over all ten verbs. The schema says in prose only
("link only", "(annotate)") which argument belongs to which verb, so this
folder holds `dispatch` to the names it lists and no further. The table below
is pinned to the code by `../toolCall/verbArguments.test.ts`, which records
every name `buildAction` reads for each verb.

Every verb reads `verb` and `intent`. Beside those:

| verb | arguments it reads |
|---|---|
| `select` | `viewId`, then one form: `field` + `value` (one value); `field` + `values`, `exclude` (many values); `fields` + `values` (a cell); `field` + `seed`, `walk` (a neighbourhood). Also `asOf`. |
| `filter` | `viewId`, `field`, `range`. Also `asOf`. |
| `annotate` | `target`, `note` |
| `navigate` | `viewId`, `field`, `value` |
| `analyze` | `analysisId` |
| `fork` | `fromCommitId` |
| `bookmark` | `label` |
| `reencode` | `viewId`, then `channel` + `field` (one channel) or `bindings` (several) |
| `describe` | `viewId`, `slot`, `record`, `proposal` |
| `link` | `source`, `kind`, `target`, `response`, `mapping`, `channels`, `onClear`, `fold` |

`asOf` is read by the port after `buildAction`, for `select` and `filter`
only.

**Not done here:** an argument `dispatch` lists and the verb does not read is
still ignored. `{ verb: 'bookmark', label: 'x', range: [1, 2] }` lands a
bookmark and says nothing about `range`. Refusing it needs the table above as
data the schema and `buildAction` both read, which is a job of its own.
