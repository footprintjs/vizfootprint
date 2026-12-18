# One slide, several sheets

A finding can compare two charts with the same chart ID and independent
histories. Save one address per chart. Each includes the sheet, dashboard
revision, source snapshot, commit and chart ID. Give the slide a unique,
stable ID. Keep the addresses and finding text in the authorized report
store. A citation never grants access.

```tsx
import { useState } from 'react';
import { pinCitation, WorkspaceStory } from 'vizfootprint/studio/workspace';
import type {
  ResolveFigure, WorkspaceCitation, WorkspaceSlide,
} from 'vizfootprint/studio/workspace';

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
} from 'vizfootprint/studio/workspace';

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

## Pin a comparison

A person or an assistant can propose two chart addresses. Resolve each
address through the viewer's authorized sheet registry before showing it.
Keep the primary sheet active. The companion is a detached chart with no
assistant action target. Pin both rows in the view revision when the
chosen rows change. Use one citation per chart, even if the chart IDs
coincide on two sheets.

```tsx
import {
  PinnedComparison, appendFinding, type ComparisonPins,
  type ResolveFigure, type WorkspaceSlide,
} from 'vizfootprint/studio/workspace';

export function Compare({ pins, resolve, story, save }: {
  pins: ComparisonPins;
  resolve: ResolveFigure;
  story: readonly WorkspaceSlide[];
  save: (draft: readonly WorkspaceSlide[]) => void;
}) {
  return <PinnedComparison citations={pins} resolve={resolve}
    relation="Both charts cover the East region in May."
    onSave={citations => save(appendFinding(story, {
      id: crypto.randomUUID(), citations,
      text: 'East orders and East returns cover the same month.',
    }))} />;
}
```

Supply a relation only when the host has checked the shared key and
scope. Hover, tap or focus a caption phrase to emphasize both cited marks.
Without a relation each caption targets only its own chart. Each phrase button describes the affected charts. Its pressed state tracks
temporary emphasis, including keyboard focus. Use Escape to dismiss.
The two panels stack at narrow widths. Show the separate
measures, units and periods even when the labels agree.

Omit `onSave` for read-only access. Set `saving` during a pending write.
The button rechecks both citations and values before handing the frozen
pair to the host. Recheck ownership, access, row membership, source versions
and the relation at the write boundary, then persist both snapshots with
the single finding in one transaction. Invalidate old signals on revocation.
Key the component by viewer and grant epoch. An assistant may suggest a
pair through a current lease. Only a viewer can request the write.

## Keep the original chart in an article or slide

Use a versioned key for a local renderer. Capture the data needed to draw the
same view, including its scale, gaps and units. Use a stable key for the mark.
Store the result alongside the finding. Treat the entire saved record,
including its data and binding, as sensitive. The host must authorize every
read before calling `restoreChart`. It also owns size limits, storage,
authenticity checks and permission changes. Keep the viewer's grant current
during display and abort its signal when access ends.

```tsx
import { captureChart, restoreChart, type ChartRenderer } from 'vizfootprint/studio/workspace';

const saved = captureChart({
  citation, renderer: 'rain-dots@1', mark: 'May',
  data: { May: 0, June: 13 },
});
const rain: ChartRenderer = (data, mark) => {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return;
  const rows = Object.entries(data);
  const value = rows.find(([name]) => name === mark)?.[1];
  if (value === undefined || rows.some(([, n]) => !Number.isFinite(n) || n < 0 || n > 20)) return;
  return {
    label: 'Monthly rain', phrase: mark, value, measure: 'Rain', unit: 'mm',
    period: 'Spring', filters: 'North',
    draw: active => <svg viewBox="0 0 100 32" aria-label="Rain by month">
      {rows.map(([name, n], i) =>
        <circle key={name} cx={25 + 50 * i} cy={26 - n} r={name === active ? 5 : 2} />)}
    </svg>,
  };
};
const registry = new Map([['rain-dots@1', rain]]);
const figure = restoreChart(saved, registry, accessSignal);
```

Use the figure in your authorized resolver for both `WorkspaceArticle` and
`WorkspaceStory`. The adapter must validate its own data and return
`undefined` if the mark is missing or ambiguous. Its draw function receives
the mark only during emphasis. It should never change a live selection.
Use plain JSON values, dense arrays and plain records with enumerable string
keys. Capture rejects Map, Set, Date, typed arrays, sparse arrays, non-finite
numbers, negative zero, cycles, getters and executable code. Convert a date
to an explicit timestamp with a documented time zone in the renderer schema
before capture. Register only local code and never load code from a saved key.

### Migrating saved charts

Store the full `SavedChart` returned by `captureChart`, including its required
`binding`. This content name covers the pinned sheet, revision, source
version, commit, chart, renderer, mark and exact data string. It detects
mix-ups before the renderer runs. Anyone holding the record can recompute
the name, so keep the host's access and integrity checks in place.

`restoreChart` returns `undefined` for an older record without a binding or
for a mismatch. Reauthorize and recapture the original chart at its exact
saved revision to migrate. If the original is unavailable, leave a gap.
Never attach current data to an old finding.
