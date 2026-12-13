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
| `{subject: 'leaders', chart: 'c1'}` | All tied maxima in chart order. |
| `{subject: 'mark', mark: id}` | One current mark identified by its temporary ID. |
| `{subject: 'text_only'}` or `{subject: 'clarify'}` | A successful no-action decision with `display: 'not_attempted'`. |

A successful display includes `facts.values` and `facts.unit`. For two safe
integers with a safe integer difference, `facts.firstMinusSecond` is computed
from those measurements. Ratios, rounded differences and other derived
statistics need their own calculation. A page can show an exact visible mark or pair. Ranking requires a complete
chart. A missing peer, unresolved subject or more than two required marks
never produces a partial gesture. Use `turn.leaders(chart)` to get all ties when more than two
share the lead. The port never changes a filter or selection.

For a host that already resolved its own subject, `turn.showFinding` accepts
`{snapshot, subject: {chart, label}, peer?}`. For a server-only plan use
`planScreenPoint` with a complete authorized read. The page must still validate
and execute that plan against its current turn.

See the [real-provider pilot](finding-pilot.md) for the observed misses and costs.
