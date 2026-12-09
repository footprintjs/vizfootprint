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
| `rule.ts` | the rule for one name and one holder (`judgeName`), whose authority a taking carries (`takesAsAgent`), the names a record lands and the table they land on (`namesDeclaredBy`, `ownTableOf`), and the sentences |
| `decide.ts` | THE ONE DECIDING FUNCTION, `decideTaking`: an agent's id, the rows an act chose (any table but the session's default, or rows handed in), every name it introduces (is it a name, does it read like another holder's), each name it lands against every holder — held and reserved — and what it supersedes; `judgeSource`, the source law the writers ask |
| `ledger.ts` | the names a committed act is still writing, so a name is held from its commit on — bookkeeping only an agent's judgement reads |
| `bounds.ts` | what an agent's declaration may hold: `AGENT_DECLARATION_MAX_BYTES` (65,536 bytes as JSON) and one keyed pair per row |
| `replay.ts` | what a replayed log may say: an `adopts` or a `supersedes` the log itself contradicts refuses the replay; nothing else is judged again |

**Held and reserved.** A name is HELD where it has landed — by the analysis
whose commit landed it, at the cursor, from that commit on. It is RESERVED
where a declaration in force that no agent made says its act will land it.
Reserved blocks an agent's taking. Only a held name can be superseded, and the
commit that displaces it from an agent's analysis records that once. An
agent's declaration that has not landed reserves nothing.

**Not a lock.** Nothing here can refuse, delay or change an act whose actor is
not an agent. The ledger is written by every act and read only when an agent's
act is judged; there is no claim or hold on an id or a name.

**Names that read alike.** `../../name/visible.ts` owns what a reader can tell
apart: `nameProblem` (1 to 128 characters, no control, format, surrogate, line
or paragraph separator character) and `readsAs` (NFKC, case folded, ignorable
characters removed). `decideTaking` asks both of every name an agent's act
introduces, against every other holder's held or reserved names; `judgeSource`
asks `readsAs` against the table's own names.
