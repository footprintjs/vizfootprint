# Saying an act

One owner of the words for every act the ordered history records, below the React packages. A person's commit log, an agent's read of a history page and a test print what this folder prints.

| File | Its one job |
|---|---|
| `commitWords.ts` | the words of one commit, as its chip in the commit log reads them (`commitWords`, `commitValueWords`, `analysisLaneWords`, `isSelfDescribingKind`) |
| `actSentence.ts` | one act in one line, `who: what` (`actSentence`, `actWords`, `whoWords`), the steps of one request together (`groupedSentences`), and the reasons an act's part can be named as omitted (`OMISSION_REASONS`) |
| `options.ts` | what a host may add to the words, one shape for every function here (`WordsOptions`: `labels`, `listed`), read as JSON |
| `addedColumn.ts` | the words of an analysis act that adds one named column: its name and what its record holds about how it was made |
| `scalar.ts` | one scalar in words (`∅`, two decimals, text through the caller's strategy), shared by a commit's value and a receipt |

## The laws

1. **A sentence holds only what the record holds.** Who, as recorded (`user`, `agent`, `system`, `an unknown actor`, and who computed it when that differs); what; counts only when the record holds them. A move says the step it moved to, never "back" or "forward": the record holds the target, not the button.
2. **A commit's "what" is its chip's words.** `actWords` of a commit act is `commitWords` of the same commit (with the same options), so the commit log and the history reader cannot say one commit two ways (`ui/src/panels/CommitLog.sentence.test.tsx` holds both doors to it).
3. **A part the reader left out is named, never printed as a value.** An act whose `omitted` names its value reads "category (its value is not shown: too large to deliver)", never "category = ∅". A reason this version does not know is said as such.
4. **Text from outside goes through the one owner of caller text** (`../../../prose/quoted.ts`): path and bookmark names quoted, column names, values and ids escaped and cut at 60 characters without quotation marks. A chip draws the same text as it is, because React escapes it; so the two read alike for any text up to 60 characters with no quote, backslash or control character in it.
5. **Every exported function answers words for any JSON, for every argument, `undefined` and the options included.** A delivered act is JSON from another process: every field is read as `unknown`. A malformed pair or a kind this version does not know is said in general words ("a select act"). A value missing or malformed for its kind (an interval with no bounds, a match body with no list, a walk with no ids, an object where a scalar belongs) reads "category (a value these words cannot say)": a value is there, and these words do not print what they did not recognise. A column name that is not text reads "a column these words cannot name". `null`, a number or an array in place of an act reads "an act that cannot be said: it is not an object"; an object whose `kind` is not text reads "user: an act that cannot be said: its kind is not text"; anything but a list in place of `groupedSentences`' acts reads "acts that cannot be said: they are not a list". The empty text reads `""`. `total.test.ts` holds this: it starts from a well-formed act of every kind in `ORDERED_ACT_KINDS` and a well-formed commit of every clause kind, breaks each field, each part inside a field and each pair of fields in turn, and adds arbitrary JSON; no answer may throw, be empty, or hold `[object Object]`, `undefined` or `NaN`.
6. **Every recordable kind has its own words.** A side-act kind without an entry does not compile, and `actSentence.test.ts` is generated from `ORDERED_ACT_KINDS`, so a new kind without words fails it.
7. **Steps of one request are one sentence.** `groupedSentences(acts)` says consecutive acts with the same `correlationId` (the record's label) and the same who as one sentence: steps that are all clears as "cleared 3 selections", any others as "2 acts together: …", their words in order. Grouping is by position: steps another act came between are said apart. A label that is not text groups nothing. The label is the record's, so it may mark a screen's gesture, a host's batch or one agent turn; the words say "together", never more.
8. **"Cleared" is said only for the record's clear shape:** a `null` value on a select or filter of one column (projected as a `clear` act), or on a cell or walk. A `null` on any other act is the blank value, `∅`; a missing or malformed value is never "cleared". "Cleared 3 selections" needs three `clear` acts with a `null` value.
9. **A host's label names the chart, and nothing else changes.** Every function here takes one options object (`WordsOptions`, `./options.ts`), the same for `commitWords`, `commitValueWords`, `actWords`, `actSentence` and `groupedSentences`. `labels` maps a view id to the name a person knows the view by. A commit made on a chart the host labelled says it after its words: `category = Formal on "Price by region"`. The chart is the view a selection was made on, or the view a change of binding (`encoding:`) or of words (`prose:`) changed; an analysis, a note, the layout, a proposed chart and every side act were made on no chart and read as before. A link edge says its two views by their labels in place of their ids. A label is a name: quoted, escaped and cut at 60 characters with its length said, as a path's name is. An empty label, a label that is not text, an inherited one and labels that are not a record are no label. With no labels every act reads exactly as before (`pins.test.ts` holds the words recorded before options existed, byte for byte).
10. **A long list is cut by the one list rule, and says so.** A match names its first `listed` values, then the exact count of the rest: `category not in {a, b, c, d, e, and 35 more}`. The rule is `listed` (`../../../prose/listed.ts`), the one agent replies use; its default is five, and `listed` in the options sets it (a whole number of at least 1, or `Infinity` for every value; anything else is the default). The polarity is never cut: "not in" stays "not in". The same rule cuts the columns an added column reads and every list in its receipt.
11. **An added column says its name and what its record holds, no more.** An `__analysis__` act whose record carries the declaration of one named column says it (`./addedColumn.ts`): a formula by its text, a declared tree by the columns it reads, values a host computed by name only; a receipt on a tree or on host values follows as `(its receipt: formula = zscore, parameters = {window = 7})`, its names and values said as they are, two levels opened and anything deeper said by how much it holds. A record with no declaration (a module, a raw def, an analysis that adds no single named column) reads "analysis rate" as before. A reader that left the value out says so, as law 3 says: the history reader delivers an analysis act with its value omitted (`unsupported-value`), so an agent reading through it gets "analysis rate (its value is not shown: …)".


## What the words are

| Act | Words |
|---|---|
| point select | `category = Formal` |
| interval (filter) | `price = 100 – 150`, `price = at least 150`, `price = at least 20, less than 30`, `price = more than 150` (one owner, `rangeWords`) |
| match | `category in {A, B}`, `category not in {A}` |
| cell | `price 100 – 150 and category = Formal` |
| neighbourhood | `a and its 2 neighbours (ego, 1 hop)` |
| cleared point, interval or match | `category (cleared)` |
| cleared cell or neighbourhood | `(cleared)` |
| a value missing or malformed for its kind | `category (a value these words cannot say)` |
| analysis, test | `analysis groupby`, `test lift` |
| an added column | `added column per1000 = cases / population * 1000`, `added column rate from cases, population`, `added column score (its receipt: formula = zscore)` |
| a long match (default cut) | `category in {a, b, c, d, e, and 3 more}` |
| with `labels: { bar: 'Price by region' }` | `category = Formal on "Price by region"`; a link `"Price by region" point → scatter: filter` |
| seek | `moved to step s3` |
| fork | `went to step s2 to branch from it` |
| path acts | `switched to path "main" at step s4`, `made path "try" at step s2`, `renamed path "try" to "kept"`, `archived path "old"`, `restored path "old"`, `moved path "main" back to step s2 and kept the rest as archived path "main-rest"` |
| bookmark | `bookmarked "Big week"`, `renamed bookmark b1 to "Big week"`, `described bookmark "Big week"`, `forgot bookmark "Big week"` |
| refusal | `was refused: seek (no-such-target) on s9` |
