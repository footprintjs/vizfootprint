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
//   'viz.bookmark does not take the arguments "verb", "viewId", "field" and 1 more. ' +
//   'It takes only: label, intent. The call was refused and nothing was changed.' }
```

The call is refused whole. It is never obeyed, and the argument is never
dropped in silence: the caller is told its argument had no effect.

| File | Owns |
|---|---|
| `admit.ts` | `admit(schema, raw)`: the walker. It holds a value to the names a schema lists and hands back a new plain object, or says why not. |
| `refusal.ts` | `refusalSentence(tool, refused)`: the words, and their two bounds. |
| `admission.ts` | `argumentAdmission(served)`: one port's admission, built from the tool list that port's menu is cloned from. |

## The rule

- **One owner of the names.** `vizAsTools` builds the admission from the same
  tool list `tools()` clones, so the names are the ones the menu lists on that
  port. `after` and `max` are arguments of `paths` only where `pathEventPaging`
  is on. This folder holds no list of its own. Editing the menu a caller was
  handed changes nothing: it is a copy.
- **What an argument is.** The own enumerable string keys of one plain object,
  which is what would cross a wire as JSON. `undefined` is a call with no
  arguments. `null`, an array, a string, a number, a class instance, a `Map`,
  and an object whose prototype is not `Object.prototype` or `null` are refused
  in words. An inherited name, a non-enumerable property and a symbol key are
  not arguments: they are not read and not handed on.
- **Names only.** The walker does not check a type, `required`, an enum or
  which verb an argument belongs to. Each tool keeps those checks.
- **Every depth the schema states it, through `properties`.** A closed object
  under a listed name is held to its own names, also when an open object stands
  between. Nothing is read under `oneOf`, `anyOf`, `allOf`, `not`, `items`,
  `$ref` or beside `patternProperties`: there "listed" is not one plain answer,
  so the walker does not guess. No schema the agent port serves states a closed
  object below its top level today. `places.test.mjs` fails when one does in a
  place the walker does not reach.
- **Plain data comes out.** A tool gets a new object built from what was read
  here, so it meets no getter, no Proxy trap and no prototype. A getter under a
  listed name is refused without being run. A value under a listed name is
  handed on as it is where the schema lists no names for it: a getter deep
  inside `spec` or `record` is outside this rule.
- **Never throws.** A Proxy whose traps throw and a revoked Proxy are refused
  in words.

## The words

A refusal is the port's existing shape, `{ ok: false, reason: 'PAYLOAD_INVALID', detail }`.
It prints at most 3 of the caller's names, each quoted as JSON and cut at 32
UTF-16 code units, then a count of the rest, then the names the tool takes
(the schema's own words). So its length does not grow with what the caller
sent.

A refused call leaves nothing behind: no commit, no annotation, no bookmark,
no path event and no row in the gap ledger. The caller's names reach the reply
and nothing else. The identity check still runs first and still files its own
`guard-failed` row, as before.

## Tools that already refused keep their own words

| Tool | Its refusal | Why it is kept |
|---|---|---|
| `whats_here` on a port with `overviewMaxBytes` | `OVERVIEW_REPLY_UNAVAILABLE` | every reply on that route must fit the byte cap |
| `whats_here` `{ of: ['acts'] }` on a port with `acts` | `{ status: 'unavailable' }` | the acts page says nothing about why |
| `paths` `{ action: 'events' }` on a port with `pathEventPaging` | `PATH_EVENTS_UNAVAILABLE` | the same |
| `selection_changes` | one fixed sentence | a host may forward `read()` without the port |
| the browser tools, the walk selection reader, recent acts | `unavailable` | each is its own door with its own bound on bytes |
| point approval's `dispatch` | `POINT_APPROVAL_UNAVAILABLE` | it reads its names through `admit` and keeps its one answer |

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
