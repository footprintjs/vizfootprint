# Read exact path events in pages

A trusted in-process host can opt into path-event paging through `vizAsTools`. The host registers one port per authenticated reader and supplies the current immutable overview grant.

```ts
const port = vizAsTools(session, {
  overviewMaxBytes: 16000,
  pathEventPaging: true,
  readPosition: currentOverviewGrant,
});
```

The grant must bind the same session, reader and revision and explicitly allow `overviewPartSizes` and `pathEvents`. The latter grants every raw event in the cut and its total. The host permanently retires a withdrawn grant object and disposes the registration when it closes.

Call `viz.whats_here` with `{ of: ['paths'] }` to open a cut. Its `pathEventsPage` reference gives the cut ID, total row count, start of the inline tail and first continuation. Call `viz.paths` with `{ action: 'events', after, max }` until `next` is null. Verify that each page names the same cut and starts at the expected index. Append the inline tail after all prefix rows. Replace each raw event as a whole when applying the reconstructed list. Lifecycle events keep the fields from the native journal.

A path-event overview is a standalone partial with no complete overview position. This operation leaves the ordered-history reader's deliveries and acceptance position alone.

## A cut covers every event

A cut covers every event the journal held at the moment the cut was taken, whatever their number, and `eventsTotal` is that count. The overview is never refused because of the number of path events. `pathEventsPage` grows with the count (a byte for each digit of `eventsTotal` and of `tailFrom`, and `after` is `null` until a cut has a page), so one plan, made with the reference at its widest (`packing.ts` · `widestReference`: both counts at 16 digits and `after` a full continuation, 152 bytes), decides whether a reply is served and which parts it carries and lists in `omitted`. The reply then states its own reference, with the true numbers of the moment. So neither whether a reply is served nor which parts it carries depends on the number of path events, which every rename grows. The cost: a budget less than 64 bytes above the smallest one that served on 3.0.0 (at 0 path events; 30 at 1 to 9 events, 2 fewer for each further digit of the count) is now refused where it was served; and a served reply differs from before only when its budget lies less than those same 64 bytes (30 at 1 to 9 events, 2 fewer for each further digit) above a budget at which the parts carried before changed, and there it leaves out a part carried before and may carry another part in its place. Because the plan keeps the room for the widest reference free, a reply can list a part as `over-budget` while some of its budget stays unused: the part would have fit by less than the difference between the widest reference and the true one (64 bytes at 0 path events, 30 at 1 to 9, 2 fewer for each further digit), and the reply's unused bytes can be more than that part's listed `bytes` (at 0 events, `{ of: ['paths'] }` is a reply measured at 1,650 bytes on the earlier format that lists `paths` as `over-budget` at 132 bytes for every budget from 1,739 to 1,802, while the reply that carries `paths` is 1,739 bytes, so up to 63 bytes of budget stay unused). The widest reference is planned for counts of up to 16 digits; a count of 10^16 or more (larger than any exact integer, so no session reaches it) is outside what this plan promises. For `{ of: ['paths'] }` on the test dashboard, `paths` was carried from a budget of 1,773 bytes at 1 to 9 events, from 1,775 at 10 to 99, from 1,777 at 100 to 999 and from 1,779 at 1,000; the stable edge was 1,803 on that format and is 1,860 bytes with the current revision and cursor stamp. `widestReference.test.mjs` holds the outcome to one value at 0 to 1,000,000 events, and `partsAtWidest.test.mjs` holds the parts and `omitted` to one value at 0 to 2^53 − 1 events. Before this was so, a cut held at most 1,024 events: on a session with 1,025 an overview that asked for `paths` was refused for the rest of the session, with no reason and no cut to page from, and an agent could bring that about alone, with 1,024 calls of `viz.paths` `rename` after the first commit.

```js
const cut = await port.call('viz.whats_here', { of: ['paths'] });
const events = [];
for (let after = cut.pathEventsPage.after; after !== null;) {
  const page = await port.call('viz.paths', { action: 'events', after, max: 20 });
  events.push(...page.events);
  after = page.next;
}
events.push(...cut.paths.events);
return { total: cut.pathEventsPage.eventsTotal, events };
```

On a session with 5,000 path events and a budget of 16,000 bytes that loop makes 249 page calls, `total` is 5,000, and `events` equals the `paths.events` an ordinary port serves for the same session. `readme.test.mjs` runs this block as it is written here, and the next one.

## What it costs, and what the port holds

Each overview tries up to 20 inline rows. Each page tries up to 20 rows and fits complete rows within an 8,192-byte UTF-8 reply.

A cut copies no event. It keeps the journal's count and reads one row by its index when a page asks for it. So no work grows with the number of events: opening a cut reads the count once and at most 20 rows, and a page reads the rows it serves, at 1,000 events and at 100,000. `everyEvent.test.mjs` counts both.

What a registration holds is bounded whatever the number of events (`continuations.ts`): its four newest cuts and, of each cut, the 1,024 newest continuations it issued. A cut holds its journal through a `WeakRef` (`../../session/pathEventOverview.ts`): when the session replaces its journal, a held cut does not keep the old one alive, and a continuation of that cut is refused with the stale-cut sentence (`journalReplaced.test.mjs`). A cut is issued one continuation for each page position, so a cut read in more than 1,024 pages is issued more than 1,024, and the oldest are dropped as it goes. A reader that follows each page's `next` straight away never meets a dropped one, because the `next` a page gives is the newest of its cut. A page asked for again with the same `after` and `max` returns the same bytes while its continuation and the `next` it gave are both held and the grant and the journal stand. Serving a page makes those two the newest of their cut, so the page just served can be retried and then followed.

A continuation the port does not hold is refused in words, and the words say what to do:

```js
const page = await port.call('viz.paths', { action: 'events', after: '11111111-1111-4111-8111-111111111111' });
return page;
// → { ok: false, reason: 'PATH_EVENTS_UNAVAILABLE', detail:
//   'This port does not hold that continuation. Either it was never issued here, or it was dropped since: a port keeps its
//    4 newest cuts and the 1024 newest continuations of each, and drops them all when its grant changes. Open a new cut
//    with viz.whats_here { "of": ["paths"] }.' }
```

`../overviewBudget/README.md` ("A refusal says why") has the rule every refusal here follows, and `../overviewBudget/refusal.ts` has every sentence.

A host that sends these bytes to another recipient rechecks the captured grant and recipient immediately before enqueue. The in-process port qualifies the tool result. The MCP server requires a separate host delivery bridge before it can serve this option.

Run the two million-event test suites by file. Each suite keeps one live session and the same budgeted ports. For example, the port that answers at nine events also answers at ten and at one million. Each growth case performs at most 50,000 renames, and the whole sequence keeps its 60-second deadline.

The deadline is checked before each rename and before and after each asynchronous read. A stalled overview uses only the time remaining in the original workload. Once the deadline expires, later shape searches and growth cases cannot start more work.
