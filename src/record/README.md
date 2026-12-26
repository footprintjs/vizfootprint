# record — one path of a session, as foottrace reads it

**Experimental.** The shape may still change in a minor release.

A session keeps a log with one commit for every step. [foottrace](https://www.npmjs.com/package/foottrace) walks a record step by step, and walks back from an answer to the steps that led to it. `sessionRecord` makes a record that foottrace can read from the two things a page already saves: the definition and the log.

It opens no session and runs nothing. So the answer is the same before a save, after it, and for a file that nobody opened. The log stays the only thing you save.

```js
import { formatSlice, keysReadFromMap, sliceForKey } from 'foottrace';
import { sessionRecord } from 'vizfootprint/record';

const { record, reads, unknown, commitOf } = sessionRecord({ def, log: session.log.records });

// Which steps does the answer of the calculation "link" stand on?
console.log(formatSlice(sliceForKey(record.commitLog, 'analysis:link', keysReadFromMap(reads))));
```

```text
SLICE for 'analysis:link' — reads via: map
do-warm-days-earn (analyze#5) [wrote: analysis:link]
  leave-the-closed-day (filter#1) ← via selection:dots [wrote: selection:dots]
  what-did-each-day (analyze#2) ← via column:days:earned [wrote: analysis:earned, column:days:earned]
```

The calculation read the rows that a pick had left, and a column that an earlier step had made. Steps 3 and 4 are not in the answer: somebody picked the cool days and took that back, so the calculation never saw it. [The whole program](../../examples/session-record.mjs) runs in Node. An app that calls foottrace itself names `foottrace` among its own dependencies.

## What you get

| Part | What it holds |
| --- | --- |
| `record` | `{ commitLog, initialState }`, which is what foottrace reads. The initial state is what the definition shows before the first step: the axes of every chart, the declared links and the declared words. |
| `reads` | For every step, the keys it used. A step that used none has an empty list. |
| `unknown` | For some steps, what this record cannot say of them, in sentences. A step that is not here has nothing open, as far as its log says. |
| `commitOf` | For every step, the id of its commit. Who asked, who computed and why is on the commit. |

A step is called `<verb>#<place>`, such as `filter#4`: a range on a chart, the fourth commit of the log. The place counts over the whole log, so on one path some places are missing. What you change in any of the four changes neither the log nor the definition.

The rows of a table and the numbers that a calculation made are not in a record, because the log does not hold them. An entry says which calculation ran over which table, and which column it made. Two kinds of values are on the log, and so in the record: the p-value of a test, and the values handed to a `keyedColumn`. To see any other number, open the session.

## Which path

A session keeps a tree of steps. A foottrace record is one line of them, and `to` names the commit it ends at:

```js
const saved = { def, log };
sessionRecord(saved); // the path to the last commit of the log
sessionRecord(saved, { to: 's17' }); // the path to that commit
sessionRecord(saved, { to: null }); // the start alone, before any step
```

The names of paths are not in the log. An open session has them: `session.paths()` answers each path with its last commit, `tip`.

`log` may be the records of the log or the text that `serializeLog` wrote. If the session was opened with a default table of its own, name it here too: `sessionRecord({ def, log, defaultTable })`. The same goes for the [kinds of calculation that the page brings](../def/builtin/brought/README.md): `sessionRecord({ def, log, analyses })`. A `SessionRecordError` says why no record can be made: the log does not hold the commit, or it is out of order, or the definition or a commit cannot be read.

## The keys

| Key | What stands there |
| --- | --- |
| `selection:<chart>` | the pick in force on that chart |
| `encoding:<chart>:<channel>` | the chart's own column on that axis. Where a link brings it the column of another chart, that one stands under the key of the other chart |
| `link:<edge>` | the link, declared or edited |
| `prose:<chart>:<slot>` | the words in that slot |
| `analysis:<id>` | the last run of that calculation, as its commit says it |
| `column:<table>:<name>` | which step made that column |
| `table:<name>` | which step made the rows of that table |

`columnKey(table, name)` and `tableKey(name)` write the last two for you, also where a table has a colon in its name. The first five are the keys of [the fold](../branches/README.md). A note about a step, an arrangement of the screen and a chart that an assistant proposed are steps of the record too, and they change none of these keys.

## What a step used

| The step | What is in its list |
| --- | --- |
| a calculation that makes a column | The columns it read there, and its table, where earlier steps had made them. It reads every row of its table, so no pick counts. |
| any other calculation | The same, and every pick that narrowed its rows. |
| a calculation that reads a second table | Also that table, the columns it read there, and the picks that narrowed it. |
| a pick or a range | The column it is on, and the table, where steps had made them. |
| a walk along the ties of a network | The same, and the picks of other charts on those ties. |
| an axis, a link, a chart that an assistant proposed | Each column it names, and its table, where steps had made them. |
| words | The steps they cite, and what they say they were written against, as long as that still stands. A person's edit of an assistant's words uses those words too. |
| words that state a number of rows at a step | Also the picks that were in force at that step, and the table, where a step had made it. |
| words about an axis that a link brings from another chart | Also that link, and the axis of the other chart. |
| a note about a step | That step. |
| a clear, an arrangement of the screen | Nothing. |

A column that the table has of its own is in no list, because no step made it. Nothing here says why somebody picked what they picked. If they gave a reason, it is on the commit.

## What nobody can know

Some things are on no log. A step that depends on one has a sentence in `unknown`. Where a key may be missing from its list, the step also carries a mark of foottrace, `args` or `silent`, and the way back shows it:

```text
SLICE for 'analysis:link' — reads via: map
do-warm-days-earn (analyze#3) [wrote: analysis:link]
  ⚠ also consumed args — slice may be incomplete here
```

| When | The mark |
| --- | --- |
| The page handed in rows of its own. A step that a version before 11.8.0 recorded does not say so, also where the session was saved again since: it is read as any other over the rows of its table, and it gets no sentence and no mark for that. | `args` |
| The page's own code ran. Its commit says which columns the code made, and not which ones it read, or whether it read another table. For a test that left no column, it does not say either whether a pick narrowed its rows. The picks that may have done so stay in its list. | `silent` |
| The page's own code ran before version 11.8.0. Then the commit does not say which columns it made either. A later step that may have read one of them is marked too. Where your definition declares a calculation of the library under the same id, such a step is read as that calculation, without a sentence or a mark. A session opens it so too, unless the page registers its code first. | `silent` |
| This version cannot read what a calculation ran, for example because its kind is one of the page's own and was not handed in as `analyses`. Or its commit names no table. A later step that may have read what it made is marked too. | `silent` |
| A pick is on a column that neither the definition nor a step names for a table, or on one that its own table no longer has. The pick stays in the list, though it may not have narrowed the rows. | `silent` |
| A step reads a table that this definition does not have and no earlier step made. Or a pick, an axis, a chart that an assistant proposed, or words name such a column. | `silent` |
| Words or a note name a step that is not an earlier one of this path, one that changed nothing here, or one of which later steps have set or cleared all that this record holds. Or words name a saved selection, or a bookmark whose commit does not say at which step it stood. | `silent` |
| Words state a number of rows at a step, and a pick that was in force there, or the rows of that table, have changed since. | `silent` |
| Words say they were written against a pick, an axis or a calculation that did not stand there at that step. Or they are a person's edit, and nothing shows that the words it was made from stood there. | `silent` |
| Words name a chart's own column on an axis, and a link brings that axis another one. The chart's own rules decide which of the two it shows, and no step says how they did. | `silent` |
| An axis, a link or words are about a chart that this definition does not have. So nobody can say here on which table their columns are. | `silent` where they name a column, else none |
| A pick or a clear is on such a chart, or on a name that a session keeps for itself. No session counts it, and it changes nothing in the record. | none |

## Before you rely on it

- **Hand in the definition that the page uses.** The record does not check that the log was made with it. The start, the tables and their columns are those of the definition you hand in. A step gets a sentence where it names a chart, a table or a column that this definition does not have and no earlier step made. A calculation and a link get none about a column, because a session takes some of them over a column that nobody has. For a table whose rows come from somewhere else, the record knows only the columns that you declare. Under a changed definition the page's own code may make other columns than it did, and the record goes by what the commits say.
- **A column stands as the step made it.** An open session may have lost it since: when a source brings new rows, or when a saved session is opened and the column cannot be made again ([why that happens](../session/README.md#what-is-not-here-afterwards-and-no-older-answer-in-its-place)). No step says that a column went, so a later step is read here as if it were there. A commit may name the version of the rows it saw (`data`), and the record does not compare those.
- **The log does not say everything that an engine did.** An engine of your own may turn a column down after its step has landed, and a session leaves out every pick on a table that a step made without any rows. The record names that column, and those picks. A chart's own rules may also turn down the column that a link brings, and the record takes it that the chart took it.
- **A pick is used while it is in force, and its end is never used.** An answer that was found after a clear does not lead back to the clear.
- **Code that read a second table does not say so.** The picks on that table are not in its list. Its sentence and its mark are there.
- **Code is read by what it answered.** A session hands the page's own code every row of its table where the code declares that it makes columns, and else only the rows that the picks left. The commit does not hold that declaration, so the record goes by what the code made. The two differ only for code that answers with something else than it declares.
- **A note has only a name for what it is about.** Where a chart or a column is called like a commit, such as `s3`, the note is read as one about that commit.
- **A test spends from an error budget.** What was left for it depends on every test before it, on every path. That is not in its list.
- **An old log is read as this version opens it.** If a version before showed something else, the record has what this one shows. A step of the page's own code may differ: see the table above.
- **A record is made anew each time you ask.** The time grows with the number of steps, and faster than that where steps keep bringing new names, such as a new column in every turn. A table that the definition holds as text (CSV or JSON) is read again too, for the names of its columns. Ask when somebody wants to see the way back, and not after every step.

## Beside `why`

[`why`](../why/README.md) answers about an open session, and it stays the one to ask about a chart. The record answers about a saved one, and about every step at once.

| | `why` | the record |
| --- | --- | --- |
| What it needs | an open session | the definition and the log |
| The picks that a calculation was run under | yes | the same ones, and a sentence where its commit says that something is open |
| The step that made a column it read | when you ask about that column | on the same way back |
| The steps inside a calculation | yes | no |
| Why a chart shows these rows | yes | no: a chart is not a step |
| What stood after each step | no | yes |

In the example, `session.why({ kind: 'hypothesis', analysisId: 'link' })` names the commits of `analyze#5` and `filter#1`, and the steps inside the calculation. It does not name `analyze#2`, which made the column `earned`. For words the two differ the other way: `why` names every pick that was in force, and the step at which the words were written (`basis.atCommit`). The record names the picks that the words say they were written against, and those that were in force at a step of which they state a number of rows.

## For the host only

The record holds what the log holds: picked values, values that an assistant wrote into a column, and people's own words. No tool of the assistant answers it. Hand it only to a reader that may see the whole log.

It holds commits only. Going back in time, a change of path, an act that was refused and a bookmark are none. The [ordered history](../session/orderedHistory/README.md) has those.

## Where the code lives

| File | Its one job |
| --- | --- |
| [`sessionRecord.ts`](sessionRecord.ts) | The door: one path, step by step. It asks what a step used before that step lands. |
| [`path.ts`](path.ts) | Judges the log, and answers the steps of one path. |
| [`dashboard.ts`](dashboard.ts) | What the definition says: charts, tables, and the columns it knows of. |
| [`start.ts`](start.ts) | What the definition shows before the first step. |
| [`calculation.ts`](calculation.ts) | What the commit of a calculation says of it. |
| [`standing.ts`](standing.ts) | What stands at one point of the path, and what each step changes. |
| [`leftOut.ts`](leftOut.ts) | Which picks and clears no session counts, and why. |
| [`reads/`](reads/index.ts) | What a step used, one file for each kind of step, and one each for an axis and a number of rows in words. |
| [`unknown.ts`](unknown.ts) | Every sentence about what cannot be said. |
| [`writer.ts`](writer.ts) | The one place that writes, with foottrace's own writer. |
| [`keys.ts`](keys.ts) | How the key of a column and of a table is spelled. |

The rules are not written twice. The keys of a step come from the fold (`../branches/fold.ts`), the columns that a calculation reads and makes from the calculation itself (`../def/builtin/kinds/`), and what a step landed from the rule that a replay goes by (`../session/names/landed.ts`).

The folder must reach neither FootPrintJS nor DuckDB, so that a page can ask for a record without loading an engine. [`alone.test.ts`](alone.test.ts) asks a bundler. The random sessions in [`sessionRecord.property.test.ts`](sessionRecord.property.test.ts) hold every record against the open session, step by step. They ask whether each step used what it names, and whether every sentence is so.
