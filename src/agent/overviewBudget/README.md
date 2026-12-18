# Bounded overview replies

`vizAsTools(session, { overviewMaxBytes, readPosition })` enables a compact UTF-8
reply budget for normal overview reads. The host grants the overview and the
size of its authorized requested parts with `overviewPartSizes: true`. Rotate
and permanently retire that grant when effective access changes. The host also
binds the response to the current reader and authorizes actual transport sends.

The overview reader retains its scoped memo and authorizes a prepared reply
before installing any proposed complete position. The planner builds the
ordinary whole projection, its delta or a standalone partial. Part selection
reserves the envelope and omission rows before retaining whole values. The
port returns a detached object measured with compact JSON. Packing work does
not change the overview materializer or the separately enrolled acts reader.

Use `applySurfaceDelta(held, reply, { budgetedOverview: true })` for the opted-in
port and retain only its complete answer. The first call can pass `undefined`.
The helper recognizes a complete replacement and exact-position delta. A
delta is applied only over the complete answer it was made from: the reply
names that answer on `since.madeFrom`, the helper names the held answer from
its content (`../answerName.ts`), and the two must be equal. So a held answer
with a part taken out or changed by hand, which this form took before 3.0.0,
is refused. A partial or refusal leaves the existing baseline untouched, and
each refusal says its own cause (below, "The door says why"). Oversized parts
remain named in omission metadata. Future item readers own their retrieval.

The ordinary form, `applySurfaceDelta(held, reply)` without options, rebuilds
nothing from a reply or a held answer that carries `overviewCoverage`. For a
reply whose value is `complete` or `delta` its sentence names this form, which
takes both. For any other value it says only that the reply is read as it is:
this form does not make a whole answer from a partial reply either. For a held
answer that carries the field, under a delta that carries none, it says to ask
the delta's own port for a whole answer, and names no form. Both forms ask
whether two answers were made by one session of one definition, and whether
every omitted part is declared `unchanged-since`, through the same functions
in `../admitDelta.ts`, and both run its one name check (`isMadeFrom`). Each
compares the position itself: this form takes `basis.readPosition` alone.

## Reply sizes with cursor offers

These are UTF-8 byte counts for complete serialized replies from the public test fixtures. The earlier Unreleased entries measured intermediate formats. The counts include the metadata the port returned.

| Public call and fixture state | Bytes |
| --- | ---: |
| Nine-view fixture, ordinary `viz.whats_here`, before the first selection | 49,292 |
| One-view fixture, pick then bookmark, read the current position, then request a delta from that position | 1,985 |
| Nine-view fixture, pick and read a position, save a bookmark, then request a delta from the pre-bookmark position | 2,103 |

Both delta examples include `since.madeFrom`. The corresponding unnamed controls measure 1,898 and 2,016 bytes. An empty cursor uses `o-root`, and the first selection uses `o-s1`. The byte savings depend on which stamp is present and how many times the reply carries it. The public boundary test still admits a complete 16,000-byte reply and refuses to include the extra byte at 16,001. [Public fixture and byte checks](https://github.com/footprintjs/vizfootprint/blob/v11.0.0-beta.0/src/agent/overviewBudget/public.test.mjs)

## A refusal says why

One rule holds on three routes: `viz.whats_here` on a port with
`overviewMaxBytes`, the same tool on a port with `pathEventPaging`, and
`viz.paths { action: 'events' }` on that port. Before it, each of them
answered every refusal with one bare code, so a caller could not tell a
misspelt part from a budget the host set too low.

**Authority first, and an authority refusal stays bare.** Each route reads
the grant before it judges the arguments. (The port copies what a call sent
once, when it reads the call, before any grant is asked, so a later change to
the caller's object changes nothing; the route judges that copy. So the
caller's object is read the same way with or without a grant.) A caller with no grant gets
`{ ok: false, reason }` and nothing else, the same bytes whatever arguments it
sent, so it does not learn whether its arguments were well formed (one
exception, a call context, on `viz.paths` and on `viz.whats_here` with `of`
naming `acts` on a port opened with `acts`, is below). "No grant" is: the
host's callback returns nothing or throws; a grant the route does not accept
(it names another session, lacks `overviewPartSizes`, or its reader or
revision is not a non-empty string, of at most 256 characters on a paging
port); a grant that changed or was withdrawn during the call; a disposed
registration; on a port with `pathEventOrigins`, an origin grant that does
not read; and, for `viz.paths { action: 'events' }`, a grant without
`pathEvents`. Before the grant, the port reads the host's call context and
what picks the route: `action` on `viz.paths`, and on a port that also serves
`acts` the arguments' prototype and `of`. The two overview routes judge the
call context after the grant, as they judge the arguments, except for an
acts page. `viz.paths`, and `viz.whats_here` with `of` naming `acts` on a
port opened with `acts`, judge it before, as on 3.0.0: a call context that is
not a call identity is refused without reading the grant, whatever the grant,
with `PAYLOAD_INVALID`, the ordinary port's `detail` (for example `agentCall
must carry a non-empty toolCallId`, also for a blank one) and a gap row. The call context comes from
the host, not from the caller's arguments.

A grant without `pathEvents` still reads the other parts of the paging
overview, so there its holder is a caller with a grant: a malformed call is
told its cause, `{ of: ['asOf'] }` is served, and a well-formed request that
needs path events (no `of`, or `of` naming `paths`) gets the bare refusal.

**Every other refusal keeps its `reason` and adds `detail`**: the cause and
what the caller can do, in plain words.

```js
return await port.call('viz.whats_here', { of: ['veiws'] });
// → { ok: false, reason: 'OVERVIEW_REPLY_UNAVAILABLE', detail: 'The argument `of` names "veiws", which is not a part. The parts are: …' }
```

| Cause | `reason` | What `detail` says |
|---|---|---|
| the arguments are not one plain object of plain values | `OVERVIEW_REPLY_UNAVAILABLE`, `PATH_EVENTS_UNAVAILABLE` | send JSON data |
| a key the route does not take | both | which keys, and the keys it takes |
| `since` is not a plain string, or is longer than a position (38 UTF-16 code units) | `OVERVIEW_REPLY_UNAVAILABLE` | the rule for `since` |
| `of` is not a plain list of strings | the same | the parts that exist |
| `of` names a part that does not exist | the same | the name, and the parts that exist |
| the host's call context is not a call identity | the same | only the host can correct it |
| no reply to the request fits the budget | the same | the budget in bytes, why asking for fewer parts can cost more, and that only the host can raise the budget |
| the path journal was being changed or was replaced while the reply was made | the same | ask again |
| an error stopped the reply | both | ask again |
| `viz.paths` with no plain `action` value, on a paging port | `PATH_EVENTS_UNAVAILABLE` | name an action |
| `after` is not a continuation, or `max` is not a whole number from 1 to 20 | the same | the rule for that argument |
| a continuation the port does not hold | the same | open a new cut |
| the journal was replaced after the cut was opened | the same | open a new cut |
| one event too large for a page | `PATH_EVENT_TOO_LARGE` | which event; only the host can read it |

When a call has more than one fault, `detail` names one of them.

`refusal.ts` owns the words: a cause is data, and every sentence these
routes give once they have read the grant is written there once
(`refusal.test.mjs` pins each, word for word). Two refusals keep their own
words: the call-context refusal of `viz.paths` and of `viz.whats_here` with `of`
naming `acts`, above (`../../log/agentCall.ts`), and an acts page (`{ of: ['acts'] }`). Text the caller
sent, an argument name or a part name, is printed only through
`../quoted.ts`: at most five names, each cut at 60 UTF-16 code units, with no
control or format character printed as itself.

**A refusal fits the budget too.** On the two overview routes the sentence is
added only when the refusal with it fits `overviewMaxBytes`; otherwise the
refusal is the bare one. A budget is accepted from 50 bytes, which is the
bare refusal and nothing more, so a port opened that low never says why. A
refusal with its sentence is under 3,000 bytes whatever the caller sent, and
under 700 bytes when it quotes none of the caller's text.

**A `since` is at most as long as a position.** Every position a port issues
(`basis.readPosition`) is "r-" and a UUID, 38 UTF-16 code units
(`position.ts`), and a reply repeats `since`. So a longer `since` names no
answer the port holds, and on 3.0.0, where it was admitted up to
`overviewMaxBytes` code units, one long enough could never fit and was told
the budget sentence. It is refused with the rule for `since`:

```js
return await port.call('viz.whats_here', { since: 'x'.repeat(3900) });
// → { ok: false, reason: 'OVERVIEW_REPLY_UNAVAILABLE', detail: 'The argument `since` must be a plain string of at most 38 UTF-16 code units: …' }
```

Sent again without `since`, or with a string of at most 38 code units such as
a position the port issued (a paging port issues none), the call is judged
like any other; on the test dashboard at 4,000 bytes both are served
(`since.test.mjs` follows both). A `since` of at most 38 code units at a
budget that the request fits only without it is answered with the reply the
request gets without it, which carries no `since` (below), on a port with
`pathEventPaging` too.

**The budget cause, exactly.** A partial reply names in `omitted` every
part it does not carry, a part that `of` does not ask for too, and a name
costs bytes. So a small budget can refuse a small request and serve a larger
one. In `authorityFirst.test.mjs` a one-view dashboard with 1,400 bytes
refuses `{ of: ['asOf'] }`: its reply must name every other part as
`not-asked`, and the smallest such reply is over 1,400 bytes. The same port
serves `{}`, which carries the small parts in place of naming them and names
only the large ones, as `over-budget`. With 700 bytes both are refused. This
is the reply format at work, not a fault of the packing: no reply to
`{ of: ['asOf'] }` that names what it leaves out fits 1,400 bytes. The
sentence says it: no reply to this request fits, asking for fewer parts can
make a reply larger, a request without `of` can carry a small part in place
of naming it, and only the host can raise the budget. On a port with
`pathEventPaging`, a request that needs path events is decided with the
path-event reference at its widest (`../pathEventPaging/README.md`), so there
the sentence also says how many bytes the port keeps free for it, and that it
does so for the number of path events never to change whether a reply is served.

**Still bare.** A request that needs path events under a grant without
`pathEvents` (above). Every other refusal of a caller whose grant stands
says why.

## A held position gets the same parts

A request that sends `since` is never refused where the same request without
it is served, and when it is not answered with a delta it carries the same
parts and the same `omitted` list as that request. Two limits, stated below:
a `since` longer than a position is refused in its own sentence, and on a
port with `pathEventPaging` fewer path events may sit inline. On a port with
`overviewMaxBytes`, with `pathEventPaging` or without it:

- A delta from a position the port holds that fits the budget and rebuilds
  the answer exactly is served as before, byte for byte.
- Any other reply to a call with `since` carries the parts the same call
  without `since` carries, and the same `omitted` list with the same
  reasons: the whole answer when that call gets it, else the same partial
  one. That holds for every reason no delta is served: the delta does not
  fit, it would not rebuild the answer (a part that is gone cannot be said
  by a delta), the port does not hold the position, or the call names parts
  with `of`.
- That reply repeats `since` and says on it why it is not a delta, when it
  still fits the budget with `since` added: `served` is `"full"` or
  `"partial"`, and `reason` is `"delta-not-served"` (the port holds the
  position; `detail` says whether the delta did not fit or would not rebuild
  the answer), `"not-held"` or `"subset-requested"`.
- When there is no room for `since` beside those parts, the reply carries no
  `since` at all, never a part fewer: it is the reply of the call without
  `since`, and its `overviewCoverage` says what it is. So a reply to `since`
  that is not a delta either says why on `since` or carries no `since`.
- So a call with `since` of at most 38 UTF-16 code units is refused only
  when the same call without it is refused too, and then with the same budget
  sentence.
- Limit (a): on a port with `pathEventPaging` the parts are the same, but a
  reply that repeats `since` has less room for path events inline:
  `paths.events` may hold a few fewer of them (a review of 569 served replies
  found up to 3 fewer, in 24 of them), and the rest are read in pages from
  `pathEventsPage.after`, as always. Every event is still read by paging.
- Limit (b): a `since` longer than a position (38 UTF-16 code units) is
  refused in its own sentence (above), as before this change; the promise
  starts at a `since` that is no longer than a position.

```ts
const held = await port.call('viz.whats_here', {});         // complete, with a budget of 11,353 bytes on the test dashboard
// … a caption 9,000 bytes long lands on one view …
await port.call('viz.whats_here', { since: held.basis.readPosition });
// → { ok: true, basis, since: { requested, served: 'partial', reason: 'delta-not-served',
//      detail: 'A delta from the requested position does not fit the reply budget.' },
//     overviewCoverage: 'partial', …, omitted: [{ part: 'views', reason: 'over-budget', bytes: 19243 }] }
```

On 3.0.0 that call was refused bare while `{}` was served. On the one-view test
dashboard at 6,000 bytes, with a source version of 3,749 characters (the
basis carries it), the partial `{}` gets carries `paths`; repeating `since` would leave no room for it, so the
reply to `since` is that partial with no `since`. `heldPosition.test.mjs`
holds the cases, a seeded property over 400 generated calls (a delta, or the
parts and `omitted` of the call without `since`) and a sweep of a paging
port's budgets.

## The door says why

`applySurfaceDelta(held, reply, { budgetedOverview: true })` gives each
refusal its own sentence, owned by `doorRefusal.ts`, with advice that leads
somewhere when it is followed (`doorRefusal.test.mjs` follows each). Before,
every refusal was "The held overview does not match this reply. Request a
fresh unrestricted overview.", and on a port whose every reply is partial
that advice gave the same refusal again.

| Reply, and what is held | What the sentence says |
|---|---|
| `ok` is not `true` | not an answer; the held answer is as good as it was |
| partial, from a port with `pathEventPaging` | every reply of that port is partial, so none rebuilds a whole answer; read each as it is, and page the path events from `pathEventsPage.after` |
| partial, any other | which parts it leaves out and why; it is read as it is and the held answer is still good; when a port serves a whole answer or a delta; for "over-budget", that only the host can raise the budget |
| no `overviewCoverage` | not this form's reply; hand it to the form without options |
| another `overviewCoverage` | read as it is |
| complete or delta with a `basis`, `since` or `omitted` no port serves | which field; hand the reply as served |
| a delta, and nothing held, or no complete answer, or a reply that still carries `since`, or no `basis.readPosition` | which; apply it to the complete answer read at its position, or ask again with no arguments |
| a delta made by another session, at another revision of the same session (it says which), from another position, or from another content | "The held overview does not match this reply", why, and advice that works for that cause |
| a delta whose `since.madeFrom` is a 3.x name (`a-<length>-<8 hex>`) | that name was made by an earlier version of this library and is never compared, so the door cannot tell which answer the reply was made from; ask the port again with no arguments (the form without options says the same first sentence) |
| a delta that names the held answer and still does not lay over it | not a delta a port made from that answer |

What the door accepts did not change, except that it reads the new reply: a
complete reply whose `since.reason` is `"delta-not-served"` is taken as a
`"not-held"` one is. A value it quotes (a part name, a position, a session) is
printed through `../quoted.ts`, cut and escaped as the form without options
prints it.

