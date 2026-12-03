# notes — the Text tool

A note is words on the dashboard: the prose plane's `note:<id>` subject, with an author, refs and a basis, rendered as a cockpit cell.

```tsx
import { NoteCell, linkablesOf, mentionWorldOf } from 'vizfootprint-ui';

const world = mentionWorldOf(state);
const linkables = linkablesOf(state);
{state.notes?.map((n) => <NoteCell key={n.id} note={n} world={world} linkables={linkables} by="you" onDescribe={(id, slot, record) => view.describe(`note:${id}`, slot, record)} /* answers { ok } or { ok: false, sentence } */ onSeek={(c) => view.seek(c)} />)}
```

## The laws

- **A note is a describe.** A fresh `note:<id>` is created by its first describe; every save is one commit with a cause; null on every slot takes it off the dashboard while its commits stay, so seeking back shows it again. A note carries a `title` and a `caption` only — the session refuses any other slot on a note, so nothing can sit on one the cell cannot show or remove.
- **A new note is opened, not committed.** `fresh` renders the cell writing, with nothing in the log; the first Save is the first commit, Cancel calls `onDiscard` and the host drops the cell. The log never holds words nobody wrote.
- **The session answers every save.** `onDescribe` returns `{ ok: true }` or `{ ok: false, sentence }` (the adapter's `view.describe` answers exactly that); the editor closes only on `ok`, and a refusal stays on screen with the words intact — nothing typed is lost to a silent no.
- **Links are mentions, resolved against what the session holds.** `#s12` names a commit, `@[coastal]` a saved selection, `@[Formal wear]` a bookmark (`@name` without brackets when the name has no spaces). A marker inside a word (`issue#12`, `me@example.com`) is plain text. The picker inserts a mention for anything in `linkablesOf(state)` — choose, then press Insert; the mention lands at the caret you last had in the words, else at the end (clicking Insert takes the focus out of the textarea, so the place is remembered as you make it, not asked for afterwards). The picker's reach into the log is the newest `RECENT_COMMITS` (12) commits — an older one is linked by typing its `#id`. What you pick is the MENTION, not a row number: the list is rebuilt on every poll, so a pick that is no longer offered when you press Insert is refused ("that link is no longer offered — pick again") rather than inserting whatever now sits in its place. `mentionWorldOf(state)` is the grammar's world — name → the ID a ref carries, so a record can be renamed without touching a note. On save the mentions become refs (the id as the target, the name as the label), the same shape the analyst's replies carry, and each mention is then its own link (`PhraseLink`): a click seeks, pointing never does, and what the record says about it is written beside it in words (`../../README.md`, "A cited phrase is its own link"). Pass `onPoint` to hear the one ref the note's words point at (the phrase under the pointer, else the focused one, else `null`), told on each change. A note takes no `cursor`: its words exist only at or after the commit that wrote them, so a phrase in it can never stand at the cursor.
- **Every mention the picker offers resolves.** A name the brackets cannot carry (a `]`, a line break, a space at either end) is offered by its commit id; two saves under one name resolve to the newest and the older is offered by its id; a bookmark with neither a safe label nor a commit is not offered, and neither is one from a wire that predates bookmark ids (there is no id to link by name, so its commit is offered instead).
- **Nothing links silently.** A mention that resolves to nothing is refused with its sentence and the note is not saved until it is fixed or removed; the library's validator also refuses a ref whose commit the log does not hold.
- **The analyst's words can become a note.** "Add to dashboard" on a reply is a describe with the reply's text and refs, the analyst and its model as author, and a basis of the cursor and the live selections — so the note goes stale honestly when the selection moves, exactly like a caption. No claim level is invented for it: a level is the writer's, never the button's.
- **Judged like the dashboard's words.** Nothing of a note is derived and its basis never states encodings; a note binds nothing.

## Your own words as a link

Type `[words](target)` and the words become the link: on save the brackets and the target leave the text, and one ref spans the words with that target — the shape an agent stores, through the same `describe` door; the commit's cause says who wrote it. The target is any mention the grammar above reads: `[the South](#s12)`, `[a good week](@[Start])`, `[coast](@coastal)`.

```
typed:   [3 orders](#s12) came from the South.
stored:  text "3 orders came from the South."   refs [{ span: [0, 8], commit: 's12', label: … }]
```

- **Words** are one or more characters on one line, with no unescaped `[` or `]`. Inside them `\[`, `\]` and `\\` stand for `[`, `]` and `\`. Outside a link, `\[` is a literal bracket (and a run of backslashes before a `[` is halved, so `\\[` is a backslash before a bracket that may open a link). Nothing else is an escape.
- **Anything that is not the whole form stays as typed**: `[x]`, `[](#s1)` (empty words), `[x] (#s1)`, `[x](#s1` are plain text, and a mention inside them is still a mention, as before. A link never sits inside a mention or another link.
- A bare mention (`#s12`, `@[name]`) works exactly as before and still spans itself.
- Spans count UTF-16 code units, as the library's prose door does (an emoji is two).

**Editing gives the notation back.** Opening a note writes each ref whose words are not a bare mention of its target as `[words](target)`, built from the record, so a note the analyst wrote opens the way a person types one, and saving it unchanged sends the same text and refs. Literal brackets in stored words are escaped (`\[`), so nothing turns into a link by itself. A renamed bookmark or saved selection is written by the name that reaches it now. Where the notation cannot say the record, the note does not open for editing, and the cell says why in one sentence: two refs that overlap (the library accepts them from an agent; a typed link cannot sit inside another), a link across a line, a target no typed name reaches (a bookmark no longer held, or one whose name a saved selection takes), or a mention in the words that the record leaves unlinked (saving would link it). The note stays as it is; Remove takes it off the dashboard.

**Check this number.** For a link to a COMMIT whose words state one number, a checkbox "check this number: 3 in “3 orders”" sits under the words (a real checkbox, keyboard reachable, named with the number and the words). On, the saved ref carries `claim: { measure: 'rows', value }`, the value read from the words by the library's own digit rule (`vizfootprint/prose` · `wordsNumber`, over `digitRuns`), and every read then says whether the record holds it (`PhraseLink`). Words that hold two different numbers (`3 of 4`, `1.204`) show no checkbox but "holds more than one number, so no single one can be checked"; words with no digit, a link to a bookmark or a saved selection, and a bare mention (whose only digits are the commit's id) show none. A refusal from the session is shown as its own sentence, unchanged.

**A claim follows its words.** Editing keeps a claim on a link whose words and commit are unchanged. When the words change and still show the value as digits, it is kept; when they show another one number, the value follows them (it is the person's number); when they show none, the claim is dropped. Unchecking removes it. A value the words no longer show is never kept. The checks follow their links while you type (the same words and target at the start and the end keep their checks), so adding a link elsewhere moves no check onto another link.

**Limits.** Commit refs only, rows only, one number per link. The checkbox cannot name a table: on a dashboard with more than one table the session refuses the claim and says to name one, which this cell cannot do yet.

## Not here, on purpose

No rich text, no per-cell formulas, no right-click linking yet (the picker, the mention grammar and the typed link are the doors).
