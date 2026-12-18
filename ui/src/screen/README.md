# Use a measured dashboard from a server

Use `import { stepWords } from 'vizfootprint/ui/screen'` or
`const { stepWords } = require('vizfootprint/ui/screen')` on Node.
Both formats bundle the same screen functions and load no other runtime
modules. No browser globals or test-runner transforms are needed.
Install the package's normal peers. TypeScript uses `vizfootprint/session`
for the full recorded action type. The server declarations work with Node
types without the DOM library or a `vizfootprint/agent` mapping.
See the [server example](https://github.com/footprintjs/vizfootprint/blob/v11.1.0-beta.0/skills/vizfootprint/examples/server.mjs).

1. Choose the capabilities on the server. Use `vizScreenToolsMenu({ pages: true })`
   only when the browser permits paged reads. Use `measuredInstructions(options)` when
   attaching a fresh measurement result, or `vizScreenInstructions(options)` for tool
   reads. Match the options on the mounted assistant. Do not accept instructions
   or tool definitions supplied by a browser request.
2. Authenticate the viewer and validate the packet against the allowed chart schema.
   `CHART_DESCRIPTION_KEYS` lists possible top-level names, including optional ones.
   Validate types, sizes, nested values, dataset and field permissions separately.
   Never treat display labels as a source of executable filters.
3. Call `applyDashboardUpdate(prior, packet)` for exactly one conversation and grant.
   Start with an undefined base. Ask for a full read on an undefined result, a changed
   grant or missing history. Retain only after delivery. The result describes the
   dashboard. Read current measurements separately, even when no axes changed.
4. Send each requested action back to its authorized browser. A caption from
   `stepWords(act)` describes the request. Wait for the tool result before reporting
   success. `recordWords('select', viewId, field, value)` returns undefined when
   the short form cannot safely match the recorded wording.

[Browser side](../pointer/README.md) · [Committed descriptions](../chartContext/README.md)

## Follow a measurement

A chart can keep its axes while West moves from 4 to 6. Feed the authorized
`turn.measurements` into the server even when the description did not change.

```js
import { applyMeasurementUpdate, screenLeaders } from 'vizfootprint/ui/screen';

function leadersForTurn(previous, measurements, chart) {
  const current = applyMeasurementUpdate(previous, measurements);
  if (!current) return { refresh: true };
  return { current, result: screenLeaders(current, chart) };
}
```

Start with `previous` undefined. Retain `current` only after delivery and
only for this viewer, conversation, sheet, dataset and permission scope.
A full read replaces the base. A delta replaces changed rows by index,
removes rows beyond the new length and refreshes **all** pointing IDs.
A refusal, missing base or invalid update returns `undefined`. Clear the base
and request a new full read before quoting or pointing. A fresh full read
can still have omitted rows. Check the ranking result before using it.

The host authenticates and validates bounded JSON first. This helper checks
continuity and the 4,096-byte packet budget. Only the current browser can
confirm that a mark ID belongs to its snapshot. Wait for a successful
pointing result before claiming a highlight appeared. Keep
sending the small original packets when the model retains the chain.
Use the reconstructed picture locally for calculations and current targets.

## A comparison on a pausing page

Enable `pairedPoints: true` for the browser, server menu and instructions
together. The `point_at_mark` request takes a snapshot, a mark and an optional
`secondMark` on that same snapshot. A two-mark comparison can now finish
in one tool call. Check both display results. A failed second point does
not undo the first. [Browser setup and cancellation](../pointer/FOLLOW_UPS.md)
cover the single-call contract and how to clear a stale read.

## Display words

Pass labels separately from recorded data. A host that knows the unique
row key for this view can also opt into row counts.

```js
import { recordWords, stepWords } from 'vizfootprint/ui/screen';

recordWords('select', 'nodes', 'avg_us', 37, { fieldLabel: 'Mean latency' });
// Mean latency = 37
stepWords({
  verb: 'select', viewId: 'nodes', field: 'node_id', values: [1, 2],
  cause: { requestedBy: 'agent', computedBy: 'agent' },
}, { rowField: 'node_id' });
// Selecting 2 rows
```

Only an exact key match counts distinct valid row IDs. This describes the
requested pick. The tool result tells you what landed. The options leave
field addresses, filter values and stored history untouched. Omit them to
preserve the original wording.

## Partial descriptions and evidence choices

`applyDashboardUpdate(undefined, full, { allowPartial: true })` accepts a capped
full packet and preserves its omission count. Never use that snapshot as a
delta base. Request another full snapshot for the next turn. Enable
`allowPartial` separately on the page assistant to share incomplete structure
without measurements or actions. The default continues to refuse omissions.

For hosts with one verified, measured turn, the optional
[screen finding tool and instructions](../pointer/finding.md) are available
from this entry. The server chooses the tool and the page checks the gesture.

## Check a finding before sending it to the page

```js
import { checkFindingArgs } from 'vizfootprint/ui/screen';

checkFindingArgs({ subject: 'selection', chart: 'c1' });
// { ok: false, reason: 'bad_arguments', key: 'chart' }
checkFindingArgs({ subject: 'selection', peerLabel: 'North' });
// { ok: true }
```

Use the same export with `require('vizfootprint/ui/screen')`. The check reads
the tool's JSON arguments, including combinations that the schema alone
allows. A refusal names a known field, `unknown` for an extra key or
`arguments` for an unreadable input. No supplied key or value is quoted.
`text_only` and `clarify` ignore extra known fields with nonempty string
values and request no gesture.

Pass the original checked arguments and the snapshot served to the model to
`turn.finding(snapshot, args)`. Only the page can verify the current grant,
focus, same-chart peer, mark IDs and completeness. Wait for its result before
claiming a display. A missing focus can take priority over a comparison error.

To distinguish item size from frequency, register histograms with
`binned: true`. Enable `{ histograms: true }` on
`screenFindingTool(options)`, `checkFindingArgs(args, options)` and
`turn.finding(snapshot, args, options)`. See the
[histogram choices](../pointer/finding.md#distinguish-a-count-from-a-size).

## Continue after pointing

`screenFindingHandoff(receipt)` offers an optional, fixed instruction for the
analysis turn. Use the result of `await turn.finding(snapshot, args)`. The
host must authenticate the page response, match it to the pending call,
viewer and snapshot, and verify that the grant still allows the read. The
page must check `turn.current()` before forwarding the result and again
before delivery. Discard stale results. A receipt alone cannot prove freshness.

```js
import { screenFindingHandoff } from 'vizfootprint/ui/screen';

// On the server, after matching and authorizing the page result.
const guidance = screenFindingHandoff(receipt);
if (guidance) analysisInstructions.push(guidance);
```

Keep the question and permitted chart data separate from trusted instructions.
Treat all labels and values as untrusted data. The helper never inserts them
in the instruction. It grants no access, calls no model or tool and changes
no defaults. Replace the screen decision instructions with the analysis instructions.
Remove the forced `screen_finding` choice and offer the authorized analysis
tools for the same scope. If a requested point failed, report the failure.
A text-only request needs no display.

One shown mark or two confirmed points with their measured facts qualify.
Text-only answers, clarification, plain point calls, missing evidence and
interrupted displays return `undefined`. Never claim an unconfirmed display.
A highlight establishes only where the pointer landed. Verify the requested
scope before calculating, ask for clarification when needed and disclose
missing data. See the [histogram example](../pointer/finding.md#continue-from-one-highlight).

## Report a missing highlight

For a requested visual finding, render `screenFindingNotice(receipt)` beside
the answer when it returns a string. For example, use a visible status line
with `role="status"` and keep it in saved answers. A partial comparison can
report that only the first point was confirmed. A complete finding and
intentional no-action responses need no notice.

If the chart changed before delivery, discard the stale evidence. Pass
`undefined` for a requested highlight that you cannot confirm. A separate
analysis must establish its own current permission, data revision and
selection before computing an answer.
