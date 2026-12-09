# Saying an act

One owner of the words for every act the ordered history records, below the React packages. A person's commit log, an agent's read of a history page and a test print what this folder prints.

| File | Its one job |
|---|---|
| `commitWords.ts` | the words of one commit, as its chip in the commit log reads them (`commitWords`, `commitValueWords`, `analysisLaneWords`, `isSelfDescribingKind`) |
| `actSentence.ts` | one act in one line, `who: what` (`actSentence`, `actWords`, `whoWords`), the steps of one request together (`groupedSentences`), and the reasons an act's part can be named as omitted (`OMISSION_REASONS`) |

## The laws

1. **A sentence holds only what the record holds.** Who, as recorded (`user`, `agent`, `system`, `an unknown actor`, and who computed it when that differs); what; counts only when the record holds them. A move says the step it moved to, never "back" or "forward": the record holds the target, not the button.
2. **A commit's "what" is its chip's words.** `actWords` of a commit act is `commitWords` of the same commit, so the commit log and the history reader cannot say one commit two ways (`ui/src/panels/CommitLog.sentence.test.tsx` holds both doors to it).
3. **A part the reader left out is named, never printed as a value.** An act whose `omitted` names its value reads "category (its value is not shown: too large to deliver)", never "category = ∅". A reason this version does not know is said as such.
4. **Text from outside goes through the one owner of caller text** (`../../../prose/quoted.ts`): path and bookmark names quoted, column names, values and ids escaped and cut at 60 characters without quotation marks. A chip draws the same text as it is, because React escapes it; so the two read alike for any text up to 60 characters with no quote, backslash or control character in it.
5. **A sentence never throws, for any JSON.** A delivered act is JSON from another process: every field is read as `unknown`, a malformed pair or a kind this version does not know is said in general words ("a select act"). `null`, a number or an array reads "an act that cannot be said: it is not an object"; an object whose `kind` is not text reads "user: an act that cannot be said: its kind is not text". `actSentence.test.ts` holds this over generated JSON.
6. **Every recordable kind has its own words.** A side-act kind without an entry does not compile, and `actSentence.test.ts` is generated from `ORDERED_ACT_KINDS`, so a new kind without words fails it.
7. **Steps of one request are one sentence.** `groupedSentences(acts)` says consecutive acts with the same `correlationId` (the record's label) and the same who as one sentence: steps that are all clears as "cleared 3 selections", any others as "2 acts together: …", their words in order. Grouping is by position: steps another act came between are said apart. A label that is not text groups nothing. The label is the record's, so it may mark a screen's gesture, a host's batch or one agent turn; the words say "together", never more.

## What the words are

| Act | Words |
|---|---|
| point select | `category = Formal` |
| interval (filter) | `price = 100 – 150`, `price = at least 150` |
| match | `category in {A, B}`, `category not in {A}` |
| cell | `price 100 – 150 and category = Formal` |
| neighbourhood | `a and its 2 neighbours (ego, 1 hop)` |
| cleared point, interval or match | `category (cleared)` |
| cleared cell or neighbourhood | `(cleared)` |
| analysis, test | `analysis groupby`, `test lift` |
| seek | `moved to step s3` |
| fork | `went to step s2 to branch from it` |
| path acts | `switched to path "main" at step s4`, `made path "try" at step s2`, `renamed path "try" to "kept"`, `archived path "old"`, `restored path "old"`, `moved path "main" back to step s2 and kept the rest as archived path "main-rest"` |
| bookmark | `bookmarked "Big week"`, `renamed bookmark b1 to "Big week"`, `described bookmark "Big week"`, `forgot bookmark "Big week"` |
| refusal | `was refused: seek (no-such-target) on s9` |
