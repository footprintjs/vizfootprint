# Select tools at the host boundary

The app registers only what is available. A mounted bar reader offers `chart_context` and `point_at_mark`. The dashboard session has a separate `vizAsTools(session, options)` port. Inspect `port.tools()` for the names and schemas. Authorize both discovery and execution, and send only the permitted results.

Use `vizScreenInstructions()` from `vizfootprint/ui/pointer` for the two screen tools. Enable optional clauses only for installed capabilities. Keep the agent library, provider credentials and policy in the host. The browser owns the mounted charts. The server must check data permissions independently.

The host passes `turn.system` and `turn.tools` to its provider adapter and includes `turn.packet` beside the current user message. Match results to the original tool request ID. Never let the model supply the viewer identity. For a user who asked to point at Blue in the first chart of this example, the two tool requests are equivalent to this sequence.

```js
const read = await turn.call('chart_context', {});
if (!read.ok) throw Error('Refresh the picture');
const matches = read.marks.filter(m => m.chart === read.charts[0]?.chart && m.label === 'Blue');
if (matches.length !== 1) throw Error('Need a unique mark');
const shown = await turn.call('point_at_mark', { snapshot: read.snapshot, mark: matches[0].mark });
if (!shown.ok || shown.display !== 'shown') throw Error('Pointing was not confirmed');
```

## When a separate agent answers

Register numeric histograms with `binned: true`. To distinguish the largest
item from the most common bin, pass `{ histograms: true }` to
`screenFindingTool(options)`, `checkFindingArgs(args, options)` and
`turn.finding(snapshot, args, options)`. Keep these options under host control.
Use `largest_value` for the highest occupied interval and `most_frequent`
for the greatest count.

For a single decision use the tool with `screenFindingInstructions`
from `vizfootprint/ui/screen`. Use the [server example](../examples/server.mjs)
to check the arguments. The page calls `turn.finding` on its current snapshot.
After checking that the result still belongs to this viewer, request and grant,
start a separate analysis turn with its own tools. Use
`screenFindingHandoff(receipt)` when defined. Keep labels and measurements in
the data message. If the user asks which item is largest, check the underlying
rows or a complete aggregate. A histogram bar can locate several different
values. Report any requested point that failed.

## A follow-up that changes the task

1. The user asks which group stands out. Read visible values and compare groups in the same metric and window. If only one period exists, explain that history would be needed.
2. The user says “then do that”. Include the prior question and the **delivered** answer. Let the model choose an authorized historical read for the same subject, metric, unit and comparable windows. A history reader belongs to the data host. Viz supplies no historical data service.
3. If earlier observations are unavailable, state exactly which measurement is missing. An hourly mean cannot establish yesterday's P95. A formatter must preserve the new result. Replaying the previous comparison fails the task.

[Test provider and real session](../examples/agent.mjs) · [Browser tool adapter](../examples/dashboard.mjs)

## A question about a number

Resolve the authorized snapshot, unit, selection and time window before a
measurement with `vizfootprint/data`. Use `calculateMeasure`
for one result and `compareMeasures` for a difference, ratio or percentage.
Return the measured values and counts. Keep a peer comparison distinct from a
historical baseline. If a prior period is missing, say which observation the
host needs. Resolve the same measured keys again before showing the marks.
