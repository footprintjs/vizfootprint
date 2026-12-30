# Collect charts from one conversation

Pass each completed, authorized result to `addResult`. It asks the
[chart recommender](../dashboardCharts/intent/README.md) to bind verified
fields. This entry runs in plain JavaScript without React, a network request
or an extra model turn. The app supplies the question's intent and the data.

```js
import {
  createConversationDashboard, addResult, conversationResultIssue, readPanel,
} from 'vizfootprint/conversation';

const result = {
  conversation: 'chat-7', resultId: 'desk-wait', revision: 1,
  title: 'Wait by desk', intent: 'compare', fields: ['desk', 'minutes'],
  subject: 'Queue wait', statistic: 'Median', grain: 'aggregate', unit: 'min',
  scope: 'Departures', window: '2026-03-01 UTC',
  rows: [{ desk: 'North', minutes: 4 }, { desk: 'South', minutes: 8 }],
};
const issue = conversationResultIssue(result);
if (issue) console.warn(issue);
const state = addResult(createConversationDashboard('chat-7'), result);
const [pin] = state.panels;

// A real resolver checks the current viewer's access to this exact address.
let granted = true;
const resolve = ref => granted && ref.conversation === result.conversation &&
  ref.resultId === result.resultId && ref.revision === result.revision ? result : undefined;
console.log(readPanel(pin, resolve)?.chartKind); // bar
granted = false;
console.log(readPanel(pin, resolve)); // undefined
```

Run [the refresh and replay example](../../examples/conversation.mjs) with
`node examples/conversation.mjs` from the package root. Load
[`ConversationDashboard`](../../studio/src/conversation/README.md)
for the optional Studio grid.

## Read large results repeatedly

For repeated reads, prepare one detached snapshot as each authorized revision arrives. The example below uses the same result and grant as above.

```js
import { prepareConversationResult } from 'vizfootprint/conversation';

const snapshot = prepareConversationResult(result);
const preparedState = addResult(createConversationDashboard('chat-7'), snapshot);
const [address] = preparedState.panels;
const read = ref => resolve(ref) === result ? snapshot : undefined;
granted = true;
console.log(readPanel(address, read)?.chartKind); // bar
granted = false;
console.log(readPanel(address, read)); // undefined
```

Check authorization and expiry on every lookup. Replace the snapshot on a new revision. Discard it on withdrawal. The [evidence guide](#preparing-and-reopening-evidence) covers identity across restarts.

## Supply a complete measurement

| Intent | Ordered fields | What the app must supply |
| --- | --- | --- |
| `trend` | Time, measure | At least two distinct times. Use either ISO dates or whole epoch milliseconds. The line uses the original type. Numeric epochs also allow `prefer: 'scatter'`. |
| `compare` | Category, measure | One measured value per category in a common unit and scope. |
| `matrix` | Category, category, measure | One value per observed pair. Missing pairs remain blank. |
| `relationship` | Measure, measure | At least two complete observations paired by the same subject, time and grain. Require `xUnit` for the first and `unit` for the second. Use `unitless` where appropriate. |
| `distribution` | Measure | Individual observations with `grain: 'observation'`, the literal `statistic: 'Observed'` and enough spread for ten distinct equal-width bins. |

Use plain data records with finite numeric measurements. Each result takes
1 to 100,000 rows. Each category axis takes up to 24 distinct labels.
Categories may be strings, finite numbers or booleans. Values that display
the same label must identify the same typed category. Use 1 to 160
characters without control characters for names, IDs, categories and labels.
Trend dates use the [range reader](../data/rangeEnd/README.md) in years
0001 through 9999. Supply at most one sample per millisecond.

The host defines the population, time zone, window, units, statistic and
grain (`observation` or `aggregate`). Include the grouping and filters in
the meaning. Two separate rankings cannot supply a joint measurement.
Percentiles cannot reconstruct a distribution of individual requests.
The library checks the submitted shape and cell types. The host must
verify what each measurement represents and resolve ambiguous questions
before delivery. `conversationResultIssue(result)` returns a reason for
invalid data or an unsupported preference, otherwise `undefined`.

## Replay and save

- Store one dashboard state per authorized viewer and conversation. Use
  opaque IDs. Treat state and saved findings as private. Persist only the
  returned state. Call `restoreConversationDashboard(conversation, saved)`
  with JSON text or a parsed document. Malformed, inconsistent and
  cross-conversation records return `undefined`. The returned state is
  frozen. A successful restore still requires a fresh lookup for each panel.
- Keep `resultId` stable for each result stream. Increase `revision` as a
  nonnegative safe integer within that stream. After a reload, deliver the saved
  revision again before a newer one, so that the panel keeps its place. Apart from that, older, repeated, foreign
  or unaddressable deliveries leave the state unchanged. Deliver authorized
  completed results even when the body is invalid. The latest revision then
  advances to an unavailable head, retires the prior preview and blocks late
  arrivals. The next valid revision restores the slot automatically. A compatible refresh
  keeps the panel ID and position. A changed intent, field order,
  category type, time representation, subject, scope, window, statistic,
  unit or grain creates a separate panel. For an axis with mixed types,
  changing the set of displayed labels or their types also starts a new
  panel. This keeps a typed selection on its original axis.
- Call `movePanel(state, id, zeroBasedIndex)` or `dismissPanel(state, id)`.
  Dismissal survives replay and later revisions of the same panel. These
  operations update a conversation preview. For permanent dashboard edits
  use the [viewer approval flow](../dashboardCharts/README.md).
- Save an entire panel reference for each chart in a finding. Keep mark
  identity, text and [workspace citations](../../studio/src/workspace/evidence/README.md)
  in the host's protected store. A pin includes the exact result revision
  and an opaque token for the ordered measurements. Neither grants access.
- On every redraw, gesture and reopen, check the active conversation and
  call `inspectPanel(state, pin, resolve)`. The synchronous resolver must reauthorize
  the viewer, confirm expiry and supply that immutable revision. Preload
  asynchronous results and rerender on changes. Only `current` and
  `historical` include a view. Label historical pins with their revision.
  A named `expired` or `denied` response is optional. Use `undefined`
  for unknown access. Failed, invalid and changed reads withhold data.
  `readPanel(pin, resolve)` checks an exact pin without testing freshness. Clear the chart, accessible text,
  pointers and model context when this happens. Withhold a combined finding
  if any cited result is unavailable.
- Only the requested fields appear in the temporary view. Discard it when
  the grant changes. The state holds references and opaque tokens without
  chart titles, measurements or raw rows.

## Preparing and reopening evidence

Call `prepareConversationResult(result)` at admission and return the same
detached copy from an authorized resolver. This avoids repeated validation,
binning and hashing. The original input remains mutable and is never cached.
Replace the copy for a new revision. Recheck permission on every lookup.

The default identity is private to one loaded runtime. After a reload, each saved
panel reads `unavailable` until you deliver its result again with `addResult`: the saved revision first, then any
newer one. The panel keeps its position and its dismissal. To reopen panels without a new delivery, and to check a pin saved in a
finding, give a durable identity as described next.

A page reload, server
restart or another process needs a durable host mapping. To share a pin, pass
`prepareConversationResult(result, identify)` at both ends. The trusted
host's synchronous `identify(domain, digest)` must return a stable, unique,
opaque token of 16–128 URL-safe characters per viewer, conversation, domain
and digest. Names that start with `local-` belong to the library, so do not return one. For example, use random IDs from an authorized mapping that the
host has preloaded. If two results get one panel name, the first keeps its
panel and the second is delivered as unavailable. Give the second a name of
its own and deliver its next revision. A dismissed name stays dismissed: a result
that moves to one later is hidden with it, because the saved format does not say
whose name it was. Keep digests and keys private. Never persist raw digests
in the dashboard or treat a token as a grant. The library refuses a
token that is the plain digest. That catches a slip. It is not a privacy
check: a digest in another form, such as a shortened one, passes. Renderer preferences are
independent of measurement identity.

Format 2 rejects older dashboard documents. Rebuild them from authorized
original results, in delivery order. Recreate a pin only from its exact
original evidence. Apply a size limit in the host before parsing user storage.

## Turn annual results into a linked article

```js
import { createStory, validateStory, createStoryTool } from 'vizfootprint/conversation';
const result = {
  ref: 'public/counts/edition-7', scope: 'Sample library',
  from: 2022, to: 2023, mode: 'totals', order: 'highest',
  series: [{
    id: 'visits', title: 'Visits', unit: 'visits',
    source: { title: 'Fictional annual report', url: 'https://example.org/counts' },
    rows: [
      { year: 2022, value: 40, ids: ['visits/2022'] },
      { year: 2023, value: 50, ids: ['visits/2023'] },
    ],
  }],
};
const story = createStory(result);
if (validateStory(story, result)) console.log(story.sections[0].paragraphs);
const read = ref => ref === result.ref ? result : undefined;
const tool = createStoryTool(read);
await tool.execute({ ref: result.ref });
```

Pass the tool to an existing agent builder with `builder.tool(defineTool(tool))`.
A second argument to `createStoryTool` can resolve an ordinary question to an approved result. Supply one argument per call, either `{question}` or `{ref}`.
Choose a resolver with the reader's current permissions. Every field it returns should be safe for this reader.
Use a phrase's `keys` to highlight the matching marks on its adjacent chart.
Compare `ids` to find shared source observations on other charts.
Missing values have no source IDs. They leave a break in a line.
A missing endpoint or zero starting value prevents a complete ranking.
The renderer supplies layout and styling. The tool creates the text, chart data and links.
