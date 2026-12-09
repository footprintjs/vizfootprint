# The app's meaning of each act, on the agent port

A dashboard has a fixed set of interactions, and an app can write down what
each one means for the data (`readMeanings`, `vizfootprint/meaning`). A model
that helps a person reads that table in both directions through this port:

- **interaction → words**: `viz.whats_here` answers a part `meanings`: for
  each view that can be acted on, the meaning of each kind of act it can make;
  a selection that lands through `viz.dispatch` answers the meaning of the act
  just made;
- **words → interaction**: when a person asks in the words of the domain, the
  model finds the entry whose `means` or `phrases` match and makes that kind of
  act with `viz.dispatch` on its view. The library does not match words; the
  model does.

```ts
import { vizAsTools } from 'vizfootprint';
import { readMeanings } from 'vizfootprint/meaning';

const read = readMeanings([
  { viewId: 'genres', kind: 'point', means: 'Keeps only the films of that genre.', phrases: ['only dramas'] },
], (await session.overview()).views);
if (!read.ok) throw new Error(read.problems.join('\n'));
const port = vizAsTools(session, { meanings: read.meanings });

(await port.call('viz.whats_here', { of: ['meanings'] })).meanings;
// [{ viewId: 'genres', kind: 'point', means: 'Keeps only the films of that genre.', phrases: ['only dramas'], from: 'app' },
//  { viewId: 'genres', kind: 'interval', declared: false }, …]
(await port.call('viz.dispatch', { verb: 'select', viewId: 'genres', field: 'genre', value: 'Drama' })).declared;
// { means: 'Keeps only the films of that genre.', from: 'app' }
```

## The laws

1. **Three kinds of statement are never mixed.** What the record holds (what
   was done, how many rows a selection keeps) is stated as fact, as before.
   What the app declared an act means is always labelled as the app's
   (`from: 'app'`), and is the app's own words, unchanged. Why a person did
   something is never stated: nothing here says or implies a reason. The tests
   assert that the only text added to an answer is the app's own words and the
   fixed label, and that the two menu sentences name no reason.
2. **Only a table `readMeanings` served.** The port asks
   `isServedMeanings` (`../../meaning/serve.ts`: a module-private `WeakSet` the
   reader adds each table it serves to) before it calls any method of the
   value. A hand-built `{ all, undeclared }`, a Proxy, an `Object.create` of a
   served table and a copy are refused with a `TypeError`, and none of their
   code runs. So is a table from a second installed copy of the library: the
   sentence says it must come from the same copy that made this port. A served table, its lists, rows and phrases are frozen, so what
   the port reads at registration is what it reads at every answer; the port
   holds the served table itself, not a copy.
3. **Checked when the port is made.** `vizAsTools` compares the table with the
   session's own views (the kinds `overview().views` states, read synchronously
   through the session's `viewActsNow` door). The (view, kind) pairs the table
   covers must be exactly the pairs the session offers. Otherwise it throws a
   `TypeError`, as the port throws for any option it cannot take
   (`overviewMaxBytes`, `analysisResults`, `names`): `meanings was read
   against other views than this session's: …`, naming the first three
   differences and counting the rest. A session the library did not build is
   refused the same way.
4. **A meaning names the exact address an act lands on.** A table names views,
   and a view drawn as layers (a frame) lands its acts on its layer addresses
   (`net~nodes`, `net~edges`), which no row can name yet. So a table that
   declares a row for such a view is refused at registration: the `TypeError`
   names the view and its layer addresses and says to remove the row. Its
   kinds are listed `declared: false`, and an act on one of its layers answers
   no `declared`. Nothing falls back from a layer to its view, here or in the
   act sentences. Whether a view's acts land on layers is read from the
   session's one owner of that fact, the address its acts land on
   (`viewActsNow` · `frame`).
5. **Missing is shown as missing.** The part `meanings` has one entry per
   (view that can be acted on, kind), in view order and then each view's kind
   order: the app's `{ viewId, kind, means, phrases?, from: 'app' }`, or
   `{ viewId, kind, declared: false }`. An undeclared kind is listed, never
   left out. A view that cannot be acted on has no entry. The kinds are read
   from the views at each answer.
6. **`meanings` is its own part, the last one.** It is a part of
   `viz.whats_here` like `views`, so it follows `of`, the `since` delta
   (`unchanged-since` when its bytes did not change), both forms of
   `applySurfaceDelta` and a byte budget. It is the last part in the budget's
   order, so it is the first a budget leaves out, and it is served whole or
   not at all, never half a sentence. `views` keeps its bytes with and without
   the option. It is bounded by the table's bounds (300 characters a meaning,
   8 phrases of 80). Its policy row is `views`'s (`turn`, `volatile`): the
   meanings are held from registration, but the entries follow each view's
   kinds at the answer, so a view mounted again with other encodings changes
   them. Every refusal of a part name, on the plain, budgeted and paging ports
   alike, lists the parts from one owner (`../surfaceParts.ts` · `partNamesOf`),
   `meanings` last. Without the option `of: ['meanings']` is refused as an
   unknown part, and `parts` lists no `meanings`.
7. **`declared` on a landed selection.** A `select` or `filter` that lands a
   commit answers `declared: { means, from: 'app' }` when the app declared a
   meaning for that exact address and kind, beside every fact the answer had;
   it replaces none. The act is named by its commit: its view and the kind the
   commit records (`CommitRecord.kind`, written once when the session lands
   it). A clear, a refusal and every other verb answer no `declared`, and nor
   does an act the app declared nothing for.
8. **Only a selection that keeps what it names.** A match that excludes its
   values (`exclude: true`) keeps everything else, and a match that names no
   value keeps nothing: neither is the act the app's meaning describes, so
   neither answers `declared`, and its sentence says no meaning
   (`../../session/orderedHistory/sentence/declared.ts` · `keepsPlainly`, the
   one rule both read).
9. **Two sentences in the menu, only with the option.** `whats_here` and
   `dispatch` each gain one sentence at the end of their description
   (`descriptions.ts`); every other descriptor keeps its bytes. Without the
   option the menu keeps its digest, and no answer carries `meanings` or
   `declared`.
10. **Pages stay lean.** An acts page (`of: ['acts']`) and a selection-changes
   page carry no meaning text. A model joins them by the view id and kind of
   each act: the kind a page row records, on the view it names, is the entry
   of the part `meanings` with that `viewId` and `kind`. A host that says acts
   in words can pass the table to the act sentences (`WordsOptions.meanings`,
   `../../session/orderedHistory/sentence/README.md`, law 12), which say each
   act's meaning right after its own words, quoted.

## Files

| File | Job |
|---|---|
| `table.ts` | `declaredActs`: the checks at registration and the held table (`meaningsOf`, `meaningOf`); `ViewMeaning` |
| `answer.ts` | `withDeclared`: `declared` on a landed selection |
| `descriptions.ts` | the two menu sentences and `withMeaningsDescriptions` |

`../overviewReader.ts · shapeOverview` adds the part `meanings` (`../surfaceParts.ts` ·
`MEANINGS_PART`) when the port holds a table; `../vizAsTools.ts` wires the three.

## Not here

Meanings for hover, zoom and opening a view (they join the table when those
acts have kinds); a meaning on a layer address; templates inside a meaning;
checking that a declared meaning is true; matching a person's words to an act
inside the library.
