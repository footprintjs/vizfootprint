# notes — the Text tool

A note is words on the dashboard: the prose plane's `note:<id>` subject, with an author, refs and a basis, rendered as a cockpit cell.

```tsx
import { NoteCell, linkablesOf, mentionWorldOf } from 'vizfootprint/ui';

const world = mentionWorldOf(state);
const linkables = linkablesOf(state);
const tables = state.tables?.map((t) => t.name); // optional: lets the cell know a dashboard has several tables
{state.notes?.map((n) => <NoteCell key={n.id} note={n} world={world} linkables={linkables} tables={tables} by="you" onDescribe={(id, slot, record) => view.describe(`note:${id}`, slot, record)} /* answers { ok } or { ok: false, sentence } */ onSeek={(c) => view.seek(c)} />)}
```

## The laws

- **A note is a describe.** A fresh `note:<id>` is created by its first describe; every save is one commit with a cause; null on every slot takes it off the dashboard while its commits stay, so seeking back shows it again. A note carries a `title` and a `caption` only — the session refuses any other slot on a note, so nothing can sit on one the cell cannot show or remove.
- **A new note is opened, not committed.** `fresh` renders the cell writing, with nothing in the log; the first Save is the first commit, Cancel calls `onDiscard` and the host drops the cell. The log never holds words nobody wrote.
- **The session answers every save.** `onDescribe` returns `{ ok: true }` or `{ ok: false, sentence }` (the adapter's `view.describe` answers exactly that); the editor closes only on `ok`, and a refusal stays on screen with the words intact — nothing typed is lost to a silent no. When `onDescribe` throws or rejects, or answers `status: 'unknown'`, the words may be saved: the cell says that it is not known, keeps the editor open, and hands a thrown error to the host with `reportError`.
- **Links are mentions, resolved against what the session holds.** `#s12` names a commit, `@[coastal]` a saved selection, `@[Formal wear]` a bookmark (`@name` without brackets when the name has no spaces). A marker inside a word (`issue#12`, `me@example.com`) is plain text. The picker inserts a mention for anything in `linkablesOf(state)` — choose, then press Insert; the mention lands at the caret you last had in the words, else at the end (clicking Insert takes the focus out of the textarea, so the place is remembered as you make it, not asked for afterwards). The picker's reach into the log is the newest `RECENT_COMMITS` (12) commits — an older one is linked by typing its `#id`. What you pick is the MENTION, not a row number: the list is rebuilt on every poll, so a pick that is no longer offered when you press Insert is refused ("that link is no longer offered — pick again") rather than inserting whatever now sits in its place. `mentionWorldOf(state)` is the grammar's world — name → the ID a ref carries, so a record can be renamed without touching a note. On save the mentions become refs (the id as the target, the name as the label), the same shape the analyst's replies carry, and each mention is then its own link (`PhraseLink`): a click seeks, pointing never does, and what the record says about it is written beside it in words (`../../README.md`, "A cited phrase is its own link"). Pass `onPoint` to hear the one ref the note's words point at (the phrase under the pointer, else the focused one, else `null`), told on each change. A note takes no `cursor`: its words exist only at or after the commit that wrote them, so a phrase in it can never stand at the cursor.
- **Pointing links too, when the host links the words.** Pass `linking` (`usePhraseLinking`, `../linkedPhrases/README.md`) and a phrase citing a saved selection lights the rows that selection holds on every chart while it is pointed at or focused, and is marked (solid for all of its rows, dashed for some, and in its `aria-description`) when the charts point at any of them. A phrase citing a commit or a bookmark lights the rows the selection in force at that step picks, the same way, and its press stays a seek. A touch tap still only clicks. Nothing is recorded. Without `linking` the words link by click only, to the byte.
- **Every mention the picker offers resolves.** A name the brackets cannot carry (a `]`, a line break, a space at either end) is offered by its commit id; two saves under one name resolve to the newest and the older is offered by its id; a bookmark with neither a safe label nor a commit is not offered, and neither is one from a wire that predates bookmark ids (there is no id to link by name, so its commit is offered instead).
- **Nothing links silently.** A mention that resolves to nothing is refused with its sentence and the note is not saved until it is fixed or removed; the library's validator also refuses a ref whose commit the log does not hold.
- **A link that stops resolving is drawn broken.** A bookmark or a saved selection can be let go after the note cites it. The session then serves every ref of that note its check, and the phrase whose target is gone is its words with the sentence beside them (`cited bookmark "Gone", not held`), not a button (`../linkedPhrases/README.md`, "One element for every cited phrase"). Its held neighbours say what they cite (`cites #s12`). A bookmark that marks a commit on another path is still a link (pressing it moves to that path) with `bookmark "Later" is on another path` beside it; a note with no claim is never told it is on another path.
- **A press that cannot move says why.** `onSeek`, `onBookmark` and `onSaved` may return the host door's answer (`view.seek`, `view.applySaved`). A refusal, `{ ok: false, sentence }`, is shown under the words as the session said it, until the next press; a door that throws or rejects shows `the press failed` and its error is reported (`reportError`, else `console.error`). A handler that returns nothing is told nothing.
- **The analyst's words can become a note.** "Add to dashboard" on a reply is a describe with the reply's text and refs, the analyst and its model as author, and a basis of the cursor and the live selections — so the note goes stale honestly when the selection moves, exactly like a caption. No claim level is invented for it: a level is the writer's, never the button's.
- **Who wrote it is said in words.** An agent's note is tagged `by the analyst`, a person's edit of it `the analyst's words, edited`, and when the record names the model that wrote or drafted the words, a second tag says it: `model m-7` (`data-vzf="note-model"`). A person's own note carries no tag, unless its record names a model. The words come from `noteByline`'s module (`byline.ts`: `analystTag`, `modelTag`), which the story's byline under each note reads too, so a reader of either sees the same words. `noteAuthorName` says the author as a name (`Sam`, `the analyst (model m-7)`, `the analyst (model m-7), edited by Ada`), for a story's heading over notes with no title (`A note by Sam`). When a note's title and words have different authors, the story's byline says each (`slotsByline`: `title by Ada; words by the analyst (model m-7)`), so neither is credited with the other's words.
- **A notebook lists every note, whatever step is in view.** `state.notes` is the notes AT THE CURSOR: seek back to the step a note cites and the notes written after it leave that list. `state.notebook` (`../adapter/README.md`) is every note on the head's lineage, with the words it holds at the head, the last commit that wrote one of its slots (`at`, a slot taken away included) and `afterCursor` when the step in view does not hold that commit yet. A host's notebook lists `notebook` and draws a `NoteCell` for each note `notes` also holds (judged at the cursor); a note written later can be shown as such, from its recorded words.
- **Judged like the dashboard's words.** Nothing of a note is derived and its basis never states encodings; a note binds nothing.

## Your own words as a link

Type `[words](target)` and the words become the link: on save the brackets and the target leave the text, and one ref spans the words with that target — the shape an agent stores, through the same `describe` door; the commit's cause says who wrote it. The target is any mention the grammar above reads: `[the South](#s12)`, `[a good week](@[Start])`, `[coast](@coastal)`.

```
typed:   [3 orders](#s12) came from the South.
stored:  text "3 orders came from the South."   refs [{ span: [0, 8], commit: 's12', label: … }]
```

- **Words** are one or more characters on one line, with no unescaped `[` or `]`. Inside them a backslash before `[`, `]`, `\`, `#` or `@` stands for that character.
- **Outside a link, a backslash escapes the three characters that can start something: `[`, `#` and `@`.** `\[` is a literal bracket, and `\#1` or `\@team` are plain words that never become a link. A run of backslashes before one of them is halved (`\\[` is a backslash before a bracket that may open a link). A backslash anywhere else is itself.
- **Anything that is not the whole form stays as typed**: `[x]`, `[](#s1)` (empty words), `[x] (#s1)`, `[x](#s1` are plain text, and a mention inside them is still a mention, as before. A link never sits inside a mention or another link.
- A bare mention (`#s12`, `@[name]`) works exactly as before and still spans itself. One typed that names nothing is refused at save, as before, and the sentence now says how to keep it as words: "#1 names no step the log holds — to keep it as plain words, type \#1".
- Spans count UTF-16 code units, as the library's prose door does (an emoji is two).

**Editing gives the notation back.** Opening a note writes each ref whose words are not a bare mention of its target as `[words](target)`, built from the record, so a note the analyst wrote opens the way a person types one. Literal brackets in stored words are escaped (`\[`), and so is a backslash before a `#` or `@`, so nothing turns into a link by itself. A renamed bookmark or saved selection is written by the name that reaches it now.

**A note that opens can be saved unchanged, except for what a line named when it opened.** Every mention-shaped word the note leaves unlinked opens escaped (`ranked \#1 in sales`, `see \#s12`), because unescaped the save would link it or refuse it; the backslash is the honest price of a `#` that is not a link.

**A link whose target no typed name reaches opens as plain words, with a line that names it, and the save keeps the words without it.** That is a commit this log does not hold, a bookmark no longer held, or one whose only name a saved selection takes or a link cannot type (`a]b`, after a rename). The line sits with the checks, in their words: "“@Gone”: the link it carried to bookmark “b9” cannot be kept: no name a link can type reaches it here; saving keeps the words without it". Nothing is rewritten until you save; Cancel leaves the note as it was.

**Saving an opened note unchanged sends the same text and refs, except a link or a check the door refuses, which the cell names before the save** (see "A check the note already carried").

**A note the notation cannot say does not open for editing.** That covers two cases:
- two links that overlap (the library accepts them from an agent, and a typed link cannot sit inside another);
- a link across a line.

The cell says which one in a sentence. What a person can still do with such a note: read it, click each cited phrase (a click seeks the commit or applies the saved selection), and Remove it. What they cannot do: edit its words in this cell. To write it again, Remove it and type a new note.

**Check this number.** For a link to a COMMIT whose words state one number, a checkbox "check this number: 3 in “3 orders”" sits under the words (a real checkbox, keyboard reachable, named with the number and the words). On, the saved ref carries `claim: { measure: 'rows', value }`, the value read from the words by the library's own digit rule (`vizfootprint/prose` · `wordsNumber`, over `digitRuns`), and every read then says whether the record holds it (`PhraseLink`). The digit rule reads digits, not signs, so `-3 change` offers a check of 3.

Some words get a line instead of a checkbox:
- words that hold two different numbers (`3 of 4`, `1.204`): "holds more than one number, so no single one can be checked";
- words with no digit, a link to a bookmark or a saved selection, and a bare mention (whose only digits are the commit's id): nothing at all.

A refusal from the session is shown as its own sentence, unchanged.

**A claim follows its words, by one rule.** Untouched words keep the stored claim as stored, as long as the door reads them as agreeing (`3 of 4` keeps a stored 3). Edited words follow the rule freshly typed words follow:
- no number, or several numbers, means no claim, and the same line shows ("3 orders" checked, edited to "3 of 4 orders": no box, no claim);
- one number means a claim of it: the stored claim itself when it already says that number, otherwise the new value, keeping the stored table.

Unchecking removes a claim. The checks follow their links while you type (the same words and target at the start and the end keep their checks), so adding a link elsewhere moves no check onto another link. Two exceptions:
- one change that reorders several links at once (a paste over them) matches the links between by place, so a check can move with it, and the box shows where it now sits;
- deleting a link and typing it again makes a new link: it starts unchecked, and an agent's own label on the old one is not carried.

**A check the note already carried.** When a stored check is one the door would refuse, the cell shows one line for that link before any save, and the save sends the link without it:
- a check on a bookmark or saved-selection link: "the check of 3 it carried cannot be kept: a number is checked only on a link to a step, and this one links a bookmark; saving keeps the link without it";
- a check naming no table on a dashboard with several, or naming a table it no longer holds;
- a check this build cannot read.

A stored check whose value the words do not state (3 on "5 orders") opens with its box OFF and the line "the stored check (3) does not match the words, so saving drops it". Nothing is rewritten to 5 by itself: ticking the box is the person's act, and it sends 5.

**Several tables.** A check must name a table on a dashboard with more than one, which this cell cannot do yet. Where the host passes `tables` (`state.tables`, by name), the box is absent for every link, with one line: "this dashboard has several tables; a check must name one, which a note cannot do yet". A link whose stored check already names one of them keeps its box, labelled with the table. Where the host does not pass it (an older wire), the box is offered and the session refuses the save with its own sentence; the draft and the box are kept.

**Limits.** Commit refs only, rows only, one number per link, no table chosen from the cell. Each change reads the draft once. One case stays slow: a draft of `@[` repeated, because the library's mention grammar (unchanged here, and what main ran at save) takes about 30 ms per read at 10,000 characters and 2 s at 100,000.

## Not here, on purpose

No rich text, no per-cell formulas, no right-click linking yet (the picker, the mention grammar and the typed link are the doors).

## Source map

[NoteCell.tsx](NoteCell.tsx) opens, edits and saves a note, and [byline.ts](byline.ts) says who wrote it. [linkables.ts](linkables.ts) supplies the available targets, and [linkMarks.ts](linkMarks.ts) tracks which typed links keep their checks as the draft changes. For example, when a stored check names a table that has since disappeared, [storedCheck.ts](storedCheck.ts) identifies that condition and [NumberChecks.tsx](NumberChecks.tsx) explains it before saving. The [index](index.ts) lists the public note components and helpers.
