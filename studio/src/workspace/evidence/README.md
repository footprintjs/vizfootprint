# One slide, several sheets

A finding can compare two charts with the same chart ID and independent
histories. Save one address per chart. Each includes the sheet, dashboard
revision, source snapshot, commit and chart ID. Give the slide a unique,
stable ID. Keep the addresses and finding text in the authorized report
store. A citation never grants access.

```tsx
import { useState } from 'react';
import { pinCitation, WorkspaceStory } from 'vizfootprint-studio/workspace';
import type {
  ResolveFigure, WorkspaceCitation, WorkspaceSlide,
} from 'vizfootprint-studio/workspace';

function save(id: string, text: string, left: WorkspaceCitation, right: WorkspaceCitation): WorkspaceSlide {
  return { id, text, citations: [pinCitation(left), pinCitation(right)] };
}

function Review({ slides, resolve }: {
  slides: readonly WorkspaceSlide[];
  resolve: ResolveFigure;
}) {
  const [index, move] = useState(0);
  return <WorkspaceStory slides={slides} index={index} onIndexChange={move} resolve={resolve} />;
}
```

Use a pure synchronous `resolve(pin)` to look up an already authorized,
immutable figure at that **saved** commit. For an asynchronous store, load
the verified snapshots first and rerender when ready. Return `undefined`
for a denied, missing or unverifiable figure. Return the stored citation
alongside its figure so Studio can match all five fields. Copying the
incoming pin onto current measurements defeats that check.

Include the figure's `label`, `phrase`, `filters`, `period`, `measure`,
`unit`, finite `value` and `render(highlighted)`. In that function draw
the detached snapshot and emphasize just its cited marks on hover, tap
or keyboard focus. Keep all selection, history and tool callbacks out
of the renderer. Use the same scale for comparable charts. Escape
clears the highlight. The arrow keys, Home and End navigate slides
when the slide viewport has focus.

Give each figure a revocable `signal` or rerender immediately on grant
or source changes. Studio rechecks the lookup on redraw and highlight
changes. A refused citation leaves a numbered gap, hides the combined
sentence and removes the calculation. The other figures keep their own
authorized words and charts. Authorize the report itself separately.

Use a string for filters, even when it is empty. If a chart callback
throws, the slide withholds that figure and the combined finding.
On the client, each figure also isolates errors inside its React chart.
Reopen the slide to retry a failed child chart. React error boundaries
do not catch server rendering errors, so use server-safe components or
load browser-only charts after hydration.

Exactly two verified figures with matching measures, units and periods
show the second value minus the first. Include the aggregation and
population definition in the measure, and the time zone and exact dates
in the period. Different filters stay visible. A shared label alone
cannot establish comparability.

## One article across tabs

Call `appendFinding` when the reader confirms a finding. Supply only the
charts that support that paragraph. Keep each chart’s measurements in
your authorized store under the five fields of its citation. Reopening
the article does not require mounting the original sheets.

```tsx
import {
  appendFinding, WorkspaceArticle, type ResolveFigure,
} from 'vizfootprint-studio/workspace';

const orders = appendFinding([], {
  id: 'first', text: 'East recorded the most orders.',
  citations: [{ sheetId: 'orders', revision: 'v1', sourceVersion: 'may',
    commitId: 'c3', chartId: 'regions' }],
});
const story = appendFinding(orders, {
  id: 'second', text: 'West recorded the fewest returns.',
  citations: [{ sheetId: 'returns', revision: 'v1', sourceVersion: 'may',
    commitId: 'c5', chartId: 'regions' }],
});

function Read({ resolve }: { resolve: ResolveFigure }) {
  return <WorkspaceArticle slides={story} resolve={resolve} />;
}
```

Return `phrase: 'East'` for the first figure and `phrase: 'West'` for the
second. The reader links a unique, exact phrase in its paragraph to the
corresponding chart. Missing, repeated or overlapping phrases keep an
explicit control in the figure caption. Hover, tap or focus a link for
temporary emphasis. Escape clears it. A single chart sits beside its
paragraph when space permits. Several charts share a row below the text
and stack in a narrow view.

The returned array, entries and citations are frozen copies. Persist
that array in reading order alongside the archived evidence. The host
authorizes both on read. A missing figure hides the combined sentence.
Use the same array with `WorkspaceStory` to present one slide at a time.
