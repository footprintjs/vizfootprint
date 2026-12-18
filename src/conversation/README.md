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
if (issue) throw Error(issue);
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

## Supply a complete measurement

| Intent | Ordered fields | What the app must supply |
| --- | --- | --- |
| `trend` | Time, measure | At least two distinct times. Use either ISO dates or whole epoch milliseconds. The line uses the original type. Numeric epochs also allow `prefer: 'scatter'`. |
| `compare` | Category, measure | One measured value per category in a common unit and scope. |
| `matrix` | Category, category, measure | One value per observed pair. Missing pairs remain blank. |
| `relationship` | Measure, measure | At least two complete observations paired by the same subject, time and grain. Use `xUnit` for the first measure and `unit` for the second. |
| `distribution` | Measure | Individual observations with `grain: 'observation'` and enough spread for ten distinct equal-width bins. |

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
  nonnegative safe integer within that stream. Older, repeated, foreign
  or invalid deliveries leave the state unchanged. A compatible refresh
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
  and a content name for the ordered projection. Neither grants access.
- On every redraw, gesture and reopen, check the active conversation and
  call `readPanel(pin, resolve)`. The synchronous resolver must reauthorize
  the viewer, confirm expiry and supply that immutable revision. Preload
  asynchronous results and rerender on changes. A missing, denied, changed
  or throwing lookup returns `undefined`. Clear the chart, accessible text,
  pointers and model context when this happens. Withhold a combined finding
  if any cited result is unavailable.
- Only the requested fields appear in the temporary view. Discard it when
  the grant changes. The state holds references and content names without
  chart titles, measurements or raw rows.
