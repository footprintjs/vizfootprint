# Conversation dashboard

Use `ConversationDashboard` to show the results of successive questions in one responsive grid. The [conversation reducer](../../../src/conversation/README.md) handles delivery, ordering and dismissal. Load this entry when the conversation preview opens. Include the chart stylesheet once.

```tsx
import { useState } from 'react';
import { addResult, createConversationDashboard, type ConversationResult } from 'vizfootprint/conversation';
import { ConversationDashboard, type ConversationDashboardProps } from 'vizfootprint/studio/conversation';
import 'vizfootprint/ui/styles.css';

type Props = Pick<ConversationDashboardProps, 'resolve' | 'onSave' | 'onSelect' | 'selectionFor'> & {
  conversation: string;
  first: ConversationResult;
  next: ConversationResult;
};

export function Investigation({ conversation, first, next, ...ports }: Props) {
  const [state, change] = useState(() =>
    addResult(createConversationDashboard(conversation), first));
  return <>
    <button type="button" onClick={() => change(current => addResult(current, next))}>
      Show follow-up
    </button>
    <ConversationDashboard conversation={conversation} {...ports} state={state} onChange={change} />
  </>;
}
```

Create one owner per viewer and conversation. When reopening, call `restoreConversationDashboard(activeConversation, saved)` before rendering and discard invalid state. The host supplies a synchronous `resolve(ref)` for the exact authorized result revision. For an asynchronous source, return `undefined` while checking access and rerender after the authorized result arrives. Rerender immediately on withdrawal. A missing or changed snapshot shows **Result unavailable** and unmounts its chart, accessible values, description and any mark reader. Retire the host's own retained measurements and selected values at the same time.

## Host controls

- `onChange(next)` enables **Move earlier**, **Move later** and **Dismiss**. Pass the new state back to the component. The host owns persistence and any viewer approval required to edit a shared dashboard.
- `onSelect(view, emission)` receives a [chart emission](../../../src/selection/README.md) with the original typed values. Forward it once through the host's session. Use `selectionFor(view)` to return the approved `RenderSelection` after the session commits. Only link compatible fields explicitly. By default the panels are independent.
- `onSave(view, pin)` enables **Save finding**. Keep the `ConversationPanel` pin with its revision and opaque snapshot token. Resolve each saved pin with `inspectPanel(state, pin, resolve)` when reopening a finding. The first argument is a temporary, authorized projection. Save and selection actions recheck the grant at press time.
- Wrap the grid in a [dashboard context provider](../../../ui/src/chartContext/README.md) to read committed chart descriptions at `view.id`. Use `markScreenFor(view)` to supply a separately authorized mark reader for native bars, lines, scatter plots or histograms. A description alone does not establish a measurement.

## What the charts select

| Panel | Gesture and result |
| --- | --- |
| Comparison | Press a bar for its category, or drag across categories. Heights use the supplied signed measurement. |
| Trend | Brush a time interval. ISO dates keep their original strings. Numeric epochs use milliseconds. |
| Relationship | Brush a rectangle to select the two measurement ranges together. Supply `xUnit` for the first measure and `unit` for the second. |
| Distribution | Activate or brush bins of raw observations. Ten equal-width bins exclude the upper edge except in the last bin. |
| Matrix | Activate a measured cell to select both typed categories. The table uses a diverging color scale and exact numbers. Missing pairs have no button. The matrix supplies a heatmap description without an SVG mark reader. |

[Runnable delivery and reopening example](../../../examples/conversation.mjs)

## Story figures

Use the active chat ID from the host even when restoring saved state. Use a
new session when the viewer changes. Treat a failed Save or gesture as an
invalidation. The grid immediately drops the chart, registered mark reader
and context. A host render rechecks access. The grid cannot detect a remote
revocation until an action or a host refresh.

The host can map a pin to a [workspace citation](../workspace/evidence/README.md).
Use its conversation for the sheet, panel ID for the chart, result ID for the
commit, revision as text and snapshot for the source version. Store it in
the protected conversation. On reopen, match all five fields and authorize
the exact pin with `inspectPanel`. Build the paragraph from the checked data.
Return `undefined` when verification fails. Use the original statistic, units
and period when providing a workspace figure.

Render the detached chart with `<ConversationFigure view={read.view} emphasis={lit ? selection : undefined} />`.
Use a temporary typed selection for the cited mark. This component registers
no live dashboard context or gesture handlers. Clear saved text and invalidate
the host's figure on withdrawal. Default pin tokens last one runtime. See
[durable identities](../../../src/conversation/README.md#preparing-and-reopening-evidence)
when the page and server must exchange references.

## Capture one plot (experimental)

After checking the saved revision and export permission, mount an authorized
`ConversationFigure` with its saved focus. Wait for layout and fonts. Pass
its article element to the browser helper. Keep the figure stable during
capture and abort if the revision, user or access changes.

```ts
import { captureConversationPlot } from 'vizfootprint/studio/conversation';

async function snapshot(article: HTMLElement, signal: AbortSignal) {
  await document.fonts.ready;
  return captureConversationPlot(article, {
    signal, highlighted: mark => mark.classList.contains('comparison'), highlightColor: '#00786d',
  });
}
```

The helper returns one PNG data URL from a mounted SVG or matrix table.
The optional predicate adds emphasis to marks or cells. Supply a six digit
hex colour. Detached, incomplete, oversized or multiple plots can fail.
Handle a failure by stopping the download. Include only reviewed images
and captions in [the offline Story](../report/README.md#offline-blog-and-slides-experimental).
Recheck access before delivery. A downloaded copy cannot be withdrawn.
