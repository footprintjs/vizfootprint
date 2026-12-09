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
   have; a view the dashboard does not have (with up to five view ids close to
   it, by at most two single-character edits with case folded); a kind the view
   does not declare (naming the kinds it does); a view that cannot be acted on
   (`canProbe: false`); two rows for one view and kind; a blank `means`; words
   past the bounds. Nothing is served from a table with a problem.
2. **Bounds.** See below. Each is an exported constant.
3. **Read as data, once.** Only plain own data properties are read. A getter,
   a Proxy trap that throws, a symbol key, a class instance, a hole or an extra
   key on a list each make a problem sentence, never an exception, and no
   getter of the caller's is ever called. What is served is a frozen copy:
   editing the caller's table afterwards changes nothing served, and nothing
   served can be edited.
4. **Missing is shown as missing.** `forView` lists every kind the view
   declares; a kind with no row is `declared: false`, never left out.
   `undeclared()` lists them all, in view order then kind order. An empty
   table is valid: everything is undeclared. A view that cannot be acted on
   offers no kind, so it has no row and nothing undeclared. An unknown view
   answers `undefined` from `of` and an empty list from `forView`, and throws
   nothing.
5. **The label.** Every served row carries `from: 'app'`. A declared meaning
   says what the act does to the data. It is the app's statement: not
   something the record proves, and not a reason a person had. The library
   serves it labelled as the app's and does not check that the words are true.
   `meaningWords` is the one place that turns the label into words
   (`Declared by the app: …`), so every surface says it alike.
6. **Order is stable.** `all()` is in view order (the order of `views`), then
   the view's kind order, whatever the order of the app's rows. The same table
   and views give deep-equal answers.
7. **No effect.** No session, no clock, no randomness, no I/O: pure functions
   over their arguments.

## Bounds

| what | bound | constant |
|---|---|---|
| `means` | 1 to 300 characters (code points) after trimming, one paragraph | `MEANING_MAX_CHARACTERS` |
| `phrases` | at most 8 per row, no two alike after trimming | `PHRASES_MAX` |
| each phrase | 1 to 80 characters after trimming, one paragraph | `PHRASE_MAX_CHARACTERS` |
| rows | at most 1000; a longer table is refused before any row is read | `MEANINGS_MAX_ROWS` |

One paragraph means no character a name refuses as unseen or line-breaking
(`../name/visible.ts`): no control character (so no line break and no tab), no
format character, no half of a surrogate pair, no character a renderer may
draw as nothing, no blank braille pattern, no line or paragraph separator; and
at least one character a reader can see. `bounds.test.ts` pins, character by
character, that the two rules refuse the same characters. What is served is
trimmed.

## Files

| file | job |
|---|---|
| `types.ts` | the shapes: `ActMeaning`, `ViewActs`, `DeclaredMeaning`, `Meanings`, `ViewKindMeaning`, `UndeclaredAct`, `MeaningsResult` |
| `bounds.ts` | the bounds and the one words rule |
| `readData.ts` | reading a list and a row as plain data, never calling a getter |
| `nearest.ts` | the closeness rule for view ids a refusal names |
| `readMeanings.ts` | the door: read, check, serve or refuse |
| `serve.ts` | the frozen answers, in view and kind order |
| `words.ts` | `meaningWords`, the one wording of the label |

## What this does not do yet

- It is not yet read by the agent tools or by the sentences an act is told
  in. A later piece wires it in.
- Only the selection kinds a view declares have rows. Hover, zoom and opening
  a view will join the same table when those acts have names.
- It does not match a person's words to a row. `all()` hands every row, with
  its phrases, to a model or a matcher the host chooses.
