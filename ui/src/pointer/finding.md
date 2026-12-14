# Show evidence before answering

Use the [usual screen tools](README.md) for open navigation and paging. To reduce
fixed text, set `guidance: 'compact'`. This preserves the ordinary tool menu.
A text instruction alone cannot guarantee that a provider calls a tool.

A host can instead offer a single, optional evidence decision on a measured turn.
Use its menu and instructions in place of the ordinary pointing menu and guidance. The model chooses a subject, a comparison or no action. The library resolves the
current marks, waits for display, and supplies values in question order. The
host still controls who may see the data and which tools can run.

## Offer one decision

On the server, import the contract separately from the page.

```ts
import { screenFindingInstructions, screenFindingTool } from 'vizfootprint-ui/screen';

const decision = screenFindingTool();
const request = {
  system: screenFindingInstructions,
  tools: [decision],
};
```

Send the current question, focus and authorized measurements separately from
the fixed instructions. Use a single named tool choice only when the model
supports it. Release that constraint after the decision. For an explicit
text-only request the host can withhold the tool altogether or pass
`{textOnly: true}` as a third argument to `turn.finding` for a measured
comparison without any gesture. Bind this policy on the host. Never force
`point_at_mark` as the only possible outcome.

On the page, set `linkFocus: true`, supply the authorized `focus` callback
and enable `pairedPoints: true` when creating the assistant. Bind the
decision to the exact measured turn shown to this request.

```ts
const turn = await assistant.prepareWithMeasurements(false, { keepDelivered: true });
const read = turn.measurements;
if (read.ok && read.kind === 'full' && turn.current()) {
  const handle = (args: unknown) => turn.finding(read.snapshot, args);
  // Keep handle in this request's private dispatch table under screen_finding.
  // Send turn.packet and read only after the host checks the viewing grant.
}
```

The host authenticates the conversation, matches the original pending call,
and forwards only its arguments to that handler. An updated picture needs
a fresh turn. Recheck `turn.current()` before delivering the result. A failed
or unconfirmed gesture cannot justify saying it was shown. Acknowledge the
subject actually delivered, following the [focus contract](focus.md).

| Model choice | Result |
| --- | --- |
| `{subject: 'selection', against: 'leader'}` | The linked selection first and the maximum on that chart second. |
| `{subject: 'previous', peerLabel: 'North'}` | The last delivered subject and the exact, unique North on its chart. |
| `{subject: 'leaders', chart: 'c1'}` | All marks tied for the largest measured value in chart order, subject to the two-target limit. |
| `{subject: 'mark', mark: id}` | One current mark identified by its temporary ID. |
| `{subject: 'text_only'}` or `{subject: 'clarify'}` | A successful no-action decision with `display: 'not_attempted'`. |

A successful display includes `facts.values` and `facts.unit`. For two safe
integers with a safe integer difference, `facts.firstMinusSecond` is computed
from those measurements. Ratios, rounded differences and other derived
statistics need their own calculation. A page can show an exact visible mark or pair. Ranking requires a complete
chart. A missing peer, unresolved subject or more than two required marks
never produces a partial gesture. Use `turn.leaders(chart)` to get all ties when more than two
share the lead. The port never changes a filter or selection.

## Resolve the subject and the rows separately

Follow an explicit name or request first. For “this selection” or “these rows”,
check `focus.selection`. To point at it, use `selection` with its current link.
For a follow-up about the last answer, use `previous` with the fresh link in
`focus.lastDelivered`, even after deselection. If the required link is missing
or the reference is ambiguous, choose `clarify`. Never substitute the leader.

Suppose North is selected and the last answer concerned South. “How many
groups are in this selection?” asks about North. “Within these rows, which
size range is most common?” asks for `leaders` on the size histogram. Check
that the host applied the North filter to that histogram for this revision.
A shared title, linked highlight or matching row count cannot establish the
scope. If it is unknown, ask for a filtered read or explain what is missing.
The finding tool cannot apply the filter.

## Distinguish a count from a size

Register each histogram with `binned: true` and give it a meaningful
`xLabel`, such as `Members per group`. The chart title alone cannot
declare a histogram. Without `binned: true`, the view is treated as an
ordinary chart and a maximum refers to its displayed measure.

To separate size from frequency, use the same trusted option in the tool
definition, the server check and the page handler. Keep it outside the
model's arguments.

```js
import { checkFindingArgs, screenFindingTool } from 'vizfootprint-ui/screen';

const options = { histograms: true };
const tool = screenFindingTool(options);
// On the server, check the JSON args from this tool before forwarding.
const valid = checkFindingArgs(args, options);
// On the authorized page, bind the call to the measured turn.
if (valid.ok && turn.current()) {
  const receipt = await turn.finding(read.snapshot, args, options);
  // Check the same grant and turn again before delivery.
}
```

The option replaces `leaders` with two choices, both requiring `chart`.
A mismatched rank vocabulary is refused. With the default menu, `leaders`
and `turn.leaders(chart)` continue to rank displayed values. For a comparison
with `against: 'leader'`, the reference remains the highest measured mark.

- `largest_value` points to the highest occupied numeric interval of a
  binned chart. On ordinary charts it ranks displayed measures.
- `most_frequent` compares positive bar heights on a binned chart.
  A tie can point to two bins. It refuses more than two targets.

`VizHistogram` binds numeric edges to each committed mark. A custom mark
reader can supply `numericBin: [lower, upper]` on each `ScreenMark`.
The page uses these edges locally. No edges are added to the model packet.
For interval ranking every bin needs finite, increasing edges that do not
overlap another bin. Empty bins cannot win. Formatted labels, page fragments,
date bins and clipped or incomplete charts cannot establish the largest
numeric interval. If the evidence is missing, explain what could not be shown.

Consider a complete histogram of 53 groups with bin counts 37, 13 and 3.
The final interval includes its upper bound.

| Question | Evidence and answer |
| --- | --- |
| Which bin has the most groups? | `most_frequent` compares bar heights. The 3–6 bin has 37 groups. |
| How many groups are in the highest occupied interval? | Use `largest_value` for the 9–12 bin. It has 3 groups. Never sort formatted labels as strings. |
| How many groups tie for the largest size? | The histogram cannot say. If an authorized read of the same rows gives sizes 9, 12 and 12 in the last bin, two groups tie at 12. |

For exact values, identities or ties, obtain authorized rows or an aggregate
that answers that question. If unavailable, report only the verified range
and count. If “largest” could mean several things, ask which one.

## Continue from one highlight

Suppose the page showed the 9–12 bar and the user asked which groups tied.
After checking the current page result the host can add
[`screenFindingHandoff(receipt)`](../screen/README.md#continue-after-pointing)
to the next analysis request. Use an authorized calculation over the same
subset to find every group at the maximum. One highlighted bin can contain
three groups and just two tied leaders. Name both only when the calculation
identifies them and the viewer may see their names. Otherwise explain what
the bin shows and which evidence is missing.

## Show a known subject

For a host that already resolved its own subject, `turn.showFinding` accepts
`{snapshot, subject: {chart, label}, peer?}`. For a server-only plan use
`planScreenPoint` with a complete authorized read. The page must still validate
and execute that plan against its current turn.

See the [real-provider pilot](finding-pilot.md) for the observed misses and costs.
