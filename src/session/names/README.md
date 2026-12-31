# names — who holds a name

Every name an analysis's act can put into a session — its id, a column on a
table, a derived table, a declared table it fills — is shown to a person under
that name. This folder decides who may put something under one. The session
(`../session.ts`) calls it; nothing here reads the session's state except
through the `NameWorld` it is handed. The law, its tables and the tests
generated from them are in the session's README, *Who holds a name*
([`../README.md`](../README.md)).

| file | one job |
|---|---|
| `rule.ts` | the rule for one name and one holder (`judgeName`), whose authority a taking carries (`takesAsAgent`), the table a record fixes (`fixedTableOf`), the names a record lands and the table they land on (`namesDeclaredBy`, which does not compile while a kind has no answer; `ownTableOf`), the columns of a table that it cuts (`columnsOfCut`), all the names that an act holds from its commit on (`heldWith`), and the sentences |
| `landed.ts` | what an act landed where it was made (`landedWhereMade`), from its commit, its record and the definition: asked by a replay, and where a saved session is read without opening it. Which columns a commit names, because its record alone does not say them (`columnsToName`), and all the names that an act then holds (`heldWhereMade`) |
| `decide.ts` | THE ONE DECIDING FUNCTION, `decideTaking`: an agent's id and the id its record carries, the rows an act chose (rows handed in, or a table neither the session nor the record fixes, unless a library door vouched for the table), every name it introduces (is it a name, does it read like another holder's), each name it lands against every holder — held and reserved — and what it supersedes; the clause a refusal ends with when no actor was stated (`UNNAMED_ACTOR`); `judgeSource`, the source law the writers ask |
| `hostDoor.ts` | the vouch a library door gives for the table it fixed itself (`vouchRowsFixed`, `takeVouch`): membership of one frozen action object in a module-private set, used once, on no package entry (a host that imports the file by its path can reach it; it is not a secret). Its one user is the dashboard join's `analyze()` (`../columnHistory/join.ts`), whose table the host's join profile fixes |
| `ledger.ts` | which names each commit landed or is still writing, and so who holds a name where a path ends, and which columns went with a table that was cut or filled again (`NameLedger.held`) — bookkeeping only an agent's judgement and the `supersedes` of a commit read |
| `declarer.ts` | whose declaration a step ran, in the one word of its commit (`AnalysisAct.declaredBy`): when a commit says it, and what it is read as |
| `standing.ts` | what stands under each id as a log is read in its order, and whose each step is, or that nobody can tell |
| `acts.fixture.ts` | for the tests: one table, and a person's and an agent's acts on it |
| `bounds.ts` | what an agent's declaration may hold: `AGENT_DECLARATION_MAX_BYTES` (65,536 bytes as JSON) and one keyed pair per row |
| `replay.ts` | what a replayed log may say: an `adopts` or a `supersedes` the log itself contradicts refuses the replay; nothing else is judged again |

**Held and reserved.** A name is HELD where it has landed — by the analysis
whose commit landed it, on the path of the cursor, from that commit on, also where
the values are gone since. It is RESERVED
where a declaration in force that no agent made says its act will land it.
A held name answers for who declared what that commit ran (`declaredBy`, else its
actor), and never for who ran it, nor for what stands under the analysis's id by now:
a person's column stays a person's after the id has got another declaration.
A name is held to keep it for whoever is not an agent: a column that went with its
table, and that only agents made, is held for nobody (`../runtime/analysis/nameWorld.ts`).
Reserved blocks an agent's taking. Only a held name can be superseded, and the
commit that displaces it from an agent's analysis records that once. An
agent's declaration that has not landed reserves nothing.

**Not a lock.** Nothing here can refuse, delay or change an act whose actor is
not an agent. The ledger is written by every act. It is read to judge an agent's act,
and to say what an act took from an agent's; there is no claim or hold on an id or a name.

**A record carries its own id.** A record may carry an `id` (it names the
analysis in `why` and in the false-discovery ledger). An agent's record may
carry only the id it is declared under; any other is refused in a sentence.
A person's and the host's records are not asked.

**Who declared it, when its act did not land.** An act no agent made registers
its new declaration at once, and it stays in force however the act ends (as
it always has). Until that act's commit lands, the session answers
`{ by: 'unlanded', actor, ended }` for it — that act's actor, and whether the
act already ended without landing — never `host`, and the name rule's
sentences say the same. The first commit that carries it says whose it is: it names that
act's actor where an agent runs it, and otherwise it is its own actor's, who is no agent either.

**A log says whose each step is, and a replay does not guess.** The definition of the
session that opens it may be another one by then, and what a host registered is in no
log. So every commit of an agent's act says it, and every one that ran what an agent declared.
Only a commit of 14.0.0 or before does not, and one that ran what such a log left open:
`standing.ts` says how those are read, and what they cannot show.

Run `npm test -- src/session/names/keptColumn.session.test.ts` to check that a person's column
stays a person's, live and opened again. `heldNames.session.test.ts` checks names whose values are
gone or not written yet, `otherPaths.session.test.ts` steps that are brought over, and
`liveAndReplay.session.test.ts` that random sessions are read back as they were.

**The vouch is about the table only.** The table a vouched act names is not
its choice (`Taking.rows.fixedByHostDoor`); rows it hands the run are refused
as on any other act, and every other question — the id, every name it
introduces or lands — is asked exactly as without it.

**Names that read alike.** `../../name/visible.ts` owns what a reader can tell
apart, with the same character classes `visible` uses. `nameProblem` refuses a
name that is empty or longer than 128 characters; holds a control, format or
surrogate character, a line or paragraph separator, a character a renderer may
draw as nothing (`Default_Ignorable_Code_Point`) or the blank braille pattern
U+2800; holds white space other than U+0020, two spaces in a row, or a space at
the start or the end; or has no character a reader can see at all. One space
between visible characters stands (`unit price`), and so do combining marks,
which many scripts need. `readsAs` compares names after NFKC, case folding and
removing every character a renderer may draw as nothing and all white space,
so `host Score` reads like `hostScore`. An accent is part of the spelling:
`hostScoré` is another name than `hostScore`, a reader can see the difference,
and it is not refused. A known limit: letters of another script that look the
same — a Cyrillic `о` for a Latin `o` — are not caught. `decideTaking` asks
both of every name an agent's act introduces, against every other holder's held
or reserved names; `judgeSource` asks `readsAs` against the table's own names.
