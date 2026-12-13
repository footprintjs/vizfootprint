# Resolve a selection and show tied leaders

One viewer and conversation own one assistant. The host supplies an authorized
label and source-row count. When two charts have the same title and category,
only the registered view identifies the subject.

```ts
import { createVizDashboardAssistant, SCREEN_FOCUS_LIMIT } from 'vizfootprint-ui/pointer';

const assistant = createVizDashboardAssistant(dashboard, {
  charts,
  revision: readPictureRevision,
  scope: readConversationGrant,
  focus: readAuthorizedSelection,
  focusTables: ['filters'],
  linkFocus: true,
});

const turn = await assistant.prepareWithMeasurements(false, { keepDelivered: true });
const selected = turn.packet.focus?.selection;
if (selected?.chart && selected.mark && selected.snapshot) {
  const result = turn.leaders(selected.chart);
  if (result.ok && turn.current()) {
    // Include every exact maximum and the unit in the evidence sent to the agent.
    useEvidence(result);
  }
}
```

Pass `assistant.bar(viewId)` or `assistant.marks(viewId)` to its renderer.
`linkFocus` attaches the current measurement's `chart` and `snapshot` to a
matching focus. A `mark` requires an exact label on that chart. Missing labels,
off-page marks and empty selections receive no mark. Table-only selections and
description-only views have no chart link. Never infer a target from position or
a shared title. Use only the fresh IDs, including after any `chart_context` read.
When possible the tool also returns refreshed focus within its byte limit.

`turn.leaders(chart)` compares all visible measurements in that current chart,
even after a delta. It refuses pages, omissions, empty charts and expired turns.
A server with a verified full measurement can call
`screenLeaders(read, chart)` from `vizfootprint-ui/screen`. The host remains
responsible for checking freshness and authority. An unavailable measurement
cannot support a ranking.

For a filter pill or table pick, return
`{ source: 'table', viewId: 'filters', label: 'North', rowCount: 7 }` from
`focus`. The alias must be authorized in `focusTables`. Supply a public alias
and label of at most `SCREEN_FOCUS_LIMIT` UTF-16 units each. Invalid input
refuses preparation. Never truncate a label or silently substitute a prior
answer. Treat all labels as untrusted data.

After confirmed delivery call `turn.acknowledge({viewId, label})`. Supply
`source: 'table'` too for a table. Pass `null` to clear the reference.
For both `prepare` and `prepareWithMeasurements`, the optional second argument
`{keepDelivered: true}` lets a fresh full turn keep that reference after history
compaction. This requires the same explicit `scope`, the same defined
`dataVersion`, and a still-authorized view. It never carries earlier mark IDs
or measurement values across compaction. Use `reset()` when permission or
conversation ownership changes. Keep the first argument false unless both
complete history chains remain in the model request.
