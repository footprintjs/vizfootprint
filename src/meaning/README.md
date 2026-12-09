# `src/meaning/` — what each act means for the data, in the app's words

Door: `vizfootprint/meaning`.

A dashboard has a fixed set of interactions. Each view declares which kinds of
selection it can make (`capabilities[].encodings`, served as
`ViewInfo.selectionKinds`). The library knows what an act does to the rows:
which views it reaches and how many rows stay. It does not know what the act
means in the app's own words ("pressing a bar keeps only the films of that
genre"). Only the app knows that, and because the set is fixed, the app can
write it down once.

This folder is the place for that table, and its one door. A model that helps
a person reads it in both directions:

- **interaction → words**: beside an act a person made, it reads the app's
  meaning (`of(viewId, kind)`, `forView(viewId)`);
- **words → interaction**: when the person asks in domain words, it finds which
  act on which view to make (`all()`, each row with its `phrases`).

The table is data the app writes beside its dashboard definition. The
mechanism here reads it, checks it against the dashboard, and answers lookups.
It is free of the session: it takes the few view facts it needs as a plain
shape, `ViewActs`, which `ViewInfo` satisfies.

## Example

```ts
import { readMeanings, meaningWords } from 'vizfootprint/meaning';

const table = [
  { viewId: 'genres', kind: 'point', means: 'Keeps only the films of that genre.', phrases: ['only dramas', 'just comedies'] },
  { viewId: 'years', kind: 'interval', means: 'Keeps only the films released in that span of years.' },
];
const read = readMeanings(table, (await session.overview()).views);
if (!read.ok) throw new Error(read.problems.join('\n')); // every problem, each naming its row
meaningWords(read.meanings.of('genres', 'point')!); // "Declared by the app: Keeps only the films of that genre."
read.meanings.undeclared(); // [{ viewId: 'genres', kind: 'match' }, …] what the table does not say
```

## The laws

1. **Checked against the dashboard, all problems at once.** `readMeanings`
   refuses, each with a sentence that names the row (`table[2]`, counted from
   0 as the list is): a row that is not a plain object; a key a row does not
   have; a view the dashboard does not have (for the first five such rows,
   with up to five view ids close to it, see "Closeness" below); a kind the
   view does not declare (naming up to five of the kinds it does, then how
   many more); a view that cannot be acted on (`canProbe: false`); two rows for
   one view and kind; a blank `means`; words past the bounds. Every problem is
   counted; the first 50 are listed, then one sentence counts the rest.
   Nothing is served from a table with a problem.
2. **The views are read the same way.** `views` is read as data with the same
   reader as the table, and each fault is a problem sentence naming the
   view's place (`views[3]`): a view that is not a plain object, a missing or
   non-text `viewId`, an id named twice, `selectionKinds` missing, not a list,
   or holding something that is not text or a kind written twice, and a
   `canProbe` that is not `true` or `false`. Only `viewId`, `selectionKinds`
   and `canProbe` are read; every other key is never asked for, so
   `overview().views` (`ViewInfo[]`) is read as it is. A row about a view with
   a problem of its own is not judged against it.
3. **Bounds.** See below. Each is an exported constant.
4. **Read as data, once.** Only plain own data properties are read. A getter,
   a Proxy trap that throws, a symbol key, a class instance, a hole, an extra
   key on a list or a list whose `length` is not a whole number each make a
   problem sentence, never an exception. No code of the caller's runs: no
   getter is called, and nothing read is compared, counted or joined before
   its type is checked. What is served is a frozen copy:
   editing the caller's table afterwards changes nothing served, and nothing
   served can be edited.
5. **Missing is shown as missing.** `forView` lists every kind the view
   declares; a kind with no row is `declared: false`, never left out.
   `undeclared()` lists them all, in view order then kind order. An empty
   table is valid: everything is undeclared. A view that cannot be acted on
   offers no kind, so it has no row and nothing undeclared. An unknown view
   answers `undefined` from `of` and an empty list from `forView`, and throws
   nothing. `forView` answers an empty list both for a view that cannot be
   acted on and for an unknown view; the caller tells them apart from the
   views it handed in (`views.find((v) => v.viewId === id)?.canProbe === false`).
6. **Matching is exact.** `viewId` and `kind` are compared as written, code
   unit by code unit: case matters, and a composed and a decomposed spelling
   (`é` as one character or as `e` and a combining accent) are different keys.
   The library normalises neither; only the closeness hint folds case.
7. **The label.** Every served row carries `from: 'app'`. A declared meaning
   says what the act does to the data. It is the app's statement: not
   something the record proves, and not a reason a person had. The library
   serves it labelled as the app's and does not check that the words are true.
   `meaningWords` is the one place that turns the label into words
   (`Declared by the app: …`), so every surface says it alike.
8. **Order is stable.** `all()` is in view order (the order of `views`), then
   the view's kind order, whatever the order of the app's rows. The same table
   and views give deep-equal answers.
9. **No effect.** No session, no clock, no randomness, no I/O: pure functions
   over their arguments.
10. **Bounded work.** One call is linear in the size of the table and the
   views; see "Cost" below.
11. **A served table is known by where it came from.** `isServedMeanings(value)`
   is true only for a table `readMeanings` served: the reader adds each one to
   a module-private `WeakSet`, and the check asks that set and nothing else,
   so no code of the value runs. A Proxy of a served table, an
   `Object.create` of one, a copy and a hand-built `{ all, undeclared }` are
   not served tables. The agent port takes only a served table.

## Bounds

| what | bound | constant |
|---|---|---|
| `means` | 1 to 300 characters (code points) after trimming, one paragraph | `MEANING_MAX_CHARACTERS` |
| `phrases` | at most 8 per row, no two alike after trimming | `PHRASES_MAX` |
| each phrase | 1 to 80 characters after trimming, one paragraph | `PHRASE_MAX_CHARACTERS` |
| rows | at most 1000; a longer table is refused before any row is read | `MEANINGS_MAX_ROWS` |
| problems listed | at most 50, then one sentence that counts the rest | `MEANINGS_MAX_PROBLEMS` |
| rows given a closeness hint | the first 5 rows that name an unknown view | `HINTED_ROWS` |

One paragraph means no character a name refuses as unseen or line-breaking
(`../name/visible.ts`): no control character (so no line break and no tab), no
format character, no half of a surrogate pair, no character a renderer may
draw as nothing, no blank braille pattern, no line or paragraph separator; and
at least one character a reader can see. `bounds.test.ts` pins, character by
character, that the two rules refuse the same characters. What is served is
trimmed.

## Closeness

The hint names up to five view ids close to an unknown one. Case is folded;
an id is close when at most two single-character edits (insert, delete,
replace) turn one into the other, and fewer edits than the asked id has
characters, so an empty id gets no hint and a one-character id only its other
case. An id longer than 128 characters (after folding) takes no part. Rows
after the first five unknown-view rows get the plain sentence, with no hint.

## Cost

One call reads at most 1000 rows, each view and each kind once, and finds a
kind in a set. A sentence names at most five items, however long the list it
names. The views taking part in closeness are prepared once per call, and one
comparison fills only the cells within two of the diagonal, stopping at the
first row past two: at most 1 + 128 × 5 = 641 steps. So the hint costs at
most 5 × (number of views) × 641 steps in all. `nearest.test.ts` and
`hostile.test.ts` count those steps (10,000 views of 128-character ids with
one prefix, 1,000 near-miss rows), never the time.

## Files

| file | job |
|---|---|
| `types.ts` | the shapes: `ActMeaning`, `ViewActs`, `DeclaredMeaning`, `Meanings`, `ViewKindMeaning`, `UndeclaredAct`, `MeaningsResult` |
| `bounds.ts` | the bounds and the one words rule |
| `problems.ts` | every problem counted, the first 50 kept as sentences |
| `readData.ts` | reading a list and an object as plain data: no getter called, no caller code run |
| `nearest.ts` | the closeness rule for view ids a refusal names |
| `readMeanings.ts` | the door: read, check, serve or refuse |
| `serve.ts` | the frozen answers, in view and kind order; `isServedMeanings` |
| `words.ts` | `meaningWords`, the one wording of the label |

## What this does not do yet

- The agent port reads it (`vizAsTools(session, { meanings })`,
  `../agent/declaredActs/README.md`), and so do the sentences an act is told
  in (`WordsOptions.meanings`, `../session/orderedHistory/sentence/README.md`).
- A row names a view, never a layer address (`net~edges`): the port refuses a
  row for a view whose acts land on its layers.
- Only the selection kinds a view declares have rows. Hover, zoom and opening
  a view will join the same table when those acts have names.
- It does not match a person's words to a row. `all()` hands every row, with
  its phrases, to a model or a matcher the host chooses.
