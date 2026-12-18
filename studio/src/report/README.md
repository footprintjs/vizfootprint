# Linked reports

A report is an ordered list of saved paragraphs. Each paragraph shows the
charts its words cite. Move over a linked phrase, focus it with Tab or tap
it to highlight the verified marks. Escape clears the highlight. Reading leaves the
dashboard's filters, timeline and history alone.

## Load only when the reader opens

The `vizfootprint/studio/report` entry is independent of the dashboard editor
and the scrolling story player. It needs React and React DOM.
It does not load StoryDeck. Use a dynamic import at the point where
the reader opens. Import types separately so they add no runtime dependency.

```tsx
import { lazy, Suspense } from 'react';
import type { FindingReportProps } from 'vizfootprint/studio/report';

const Report = lazy(async () => ({
  default: (await import('vizfootprint/studio/report')).FindingReport,
}));

function ReportPane({ open, ...props }: FindingReportProps & { open: boolean }) {
  return open ? (
    <Suspense fallback={<p role="status">Opening report…</p>}>
      <Report {...props} />
    </Suspense>
  ) : null;
}
```

For a single paragraph, import `InlineFinding` from the same entry and pass
`noteCommitId` instead of `paragraphs`. A page that already uses
[`StoryPage`](../story/README.md#read-saved-findings-inline) can pass `inline`.
The page loads this module only when it needs that layout.

## Build from an existing session

Try [the complete saved group example](saved-group.md) to write a note,
restore a checkpoint and export the cited bars without a running dashboard.

```tsx
import { reportFromNotes, ReportReader } from 'vizfootprint/studio/report'

const paragraphs = reportFromNotes(session, access)
const reader = <ReportReader session={session} paragraphs={paragraphs}
  access={access} charts={charts} agentName="Guide" mode="slides"
  index={index} onIndexChange={setIndex} stepLabel="Finding" />
```

To omit bookkeeping notes, pass a synchronous predicate as the third argument,
for example `reportFromNotes(session, access, { include: id => publicNotes.has(id) })`.
It sees each held note's logical ID once, the same ID that `viz.note` returns
as `note`. A change of reader grant, head or cursor invalidates the result.
Use the predicate for presentation only. Always authorize the reader first.

The helper reads the active head in first-written order. It keeps the latest
edits to both slots and omits removed notes. Recompute after a head change.
Only the ID, writing commit, approved chart map, layout, sticky offset, column
count and repeat policy belong to a paragraph. The reader always takes its
session, grant, abort signal and assistant name from the current report.
Use a grant authorized for these notes and give the reader only approved
figures. This works directly with the original session. It makes no copy of
the dashboard definition, rows or providers. The optional agent name leaves
human bylines and model attribution alone. The position label defaults to
“Step”.

For a group enable `recordNoteGroups: true` at authoring time and
`allowGroups: true` on the reader grant. Keep the saved conditions beside
the ordered checkpoint. Verify that all projected IDs are present on
distinct marks in the chart at the saved version and extent. The default
point reader still refuses multiple filters. See the
[group citation contract](https://github.com/footprintjs/vizfootprint/blob/v11.1.0-beta.1/src/session/noteCitation/README.md#verify-a-group-of-rows)
for the table limit and the difference between a saved rule and a position.

## Save the words with the evidence

1. Create the authoring session with
   `dashboard.createSession({ recordNoteCitations: true })` **before** picking
   the cited points. Each point records the definition revision and the
   effective default and chart tables. A note also retains the original
   commit behind each cited bookmark. With the option off the log keeps
   its ordinary format. Older readers may reject logs with the new fields.
2. Use one note per paragraph. Cite its individual points by commit or
   bookmark with spans in the original title or caption. The existing
   `viz.note` tool accepts these references. Keep the commit that wrote
   each paragraph. The host chooses their reading order.
3. Save the ordered checkpoint with its digest and stream identity in
   authorized storage. Reopen it with the same dashboard definition,
   session options and data revision. Give the reader the restored session
   and a fresh immutable grant for that reader. See the
   [source checking rules](https://github.com/footprintjs/vizfootprint/blob/v11.1.0-beta.1/src/session/noteCitation/README.md).

Two sources can cite exactly the same words, as when a note comes from
`noteFromMarkers('Both reached 83 [1][2].', steps)`. If spans coincide,
overlap or nest, the reader prints those words once. Each source gets a
numbered control in reading order. Its accessible name includes the exact
words it cites. The numbers are local to that title or caption. A refused
source shows its own explanation and leaves other verified controls usable.

## Let the reader switch templates

An app can fix a template, bring its own layout controls or put the native
radio group inside its lazy report module. Choosing a template has no tool
call, model request or new dashboard action. Keep the chart maps and reader
grant stable when changing the layout.

```tsx
import { useState } from 'react';
import { FindingReport, ReportTemplatePicker } from 'vizfootprint/studio/report';
import type { FindingReportProps, ReportTemplate } from 'vizfootprint/studio/report';

export function Reader(props: FindingReportProps) {
  const [template, setTemplate] = useState<ReportTemplate>('scroll');
  return <>
    <ReportTemplatePicker value={template} onChange={setTemplate} />
    <FindingReport {...props} template={template} />
  </>;
}
```

| Template | Reading experience |
| --- | --- |
| `scroll` | Keep charts beside longer passages. Use the paragraph's explicit layout for exceptions such as a short introduction or three charts in one row. |
| `compare` | Put the words first, then the figures together in a responsive grid. Respect the requested column limit. |
| `column` | Stack each figure in one centered reading column up to 42 rem wide. |
| Omitted | Keep the author's layouts with automatic placement for notes without a layout. |

The same `template` option works inside `StoryPage.inline`. It never changes
the order of notes, which charts qualify, or whether a view repeats. Within
a report, hovering a different chapter temporarily takes precedence over
keyboard focus. Moving off the phrase restores the keyboard highlight.
Escape clears both. When a pointer alone highlights a phrase, Escape on
the page clears it without moving focus. A focused control outside the
report keeps its own Escape behavior. The picker uses native radio buttons and arrow keys.
Style its `[data-vzf="report-templates"]` fieldset to match the host.

## Switch between reading and slides

Use `ReportReader` inside the lazy report module to show the same saved
findings as a continuous report or one paragraph per slide.

```tsx
import { useState } from 'react';
import { ReportReader, type FindingReportProps } from 'vizfootprint/studio/report';

export function Presentation(props: FindingReportProps) {
  const [mode, setMode] = useState<'read' | 'slides'>('read');
  const [index, setIndex] = useState(0);
  return <>
    <button type="button" aria-pressed={mode === 'read'} onClick={() => setMode('read')}>Read</button>
    <button type="button" aria-pressed={mode === 'slides'} onClick={() => setMode('slides')}>Slides</button>
    <ReportReader {...props} mode={mode} index={index} onIndexChange={setIndex}
      pageClassName="slide-page" toolsClassName="slide-tools"
      actions={<button type="button" onClick={() => setMode('read')}>Read all</button>} />
  </>;
}
```

In `read` mode only the `FindingReport` props are needed. The host supplies
the scroll container. In `slides` mode the reader loads `StorySlides` from
the `vizfootprint/ui/story/page` entry. Give the slide page a
height in CSS to scroll longer findings. Previous, Next, and the focused
page's arrow, Home and End keys request a zero-based index. The host
controls when the new slide appears. Extra actions sit beside navigation
and disappear with it when the report is empty.

Each slide renders its paragraph with all its verified figures, including
any paragraph-specific chart registry and repeat policy. Give repeated
paragraphs distinct stable `id` values when reordering them. Changing slides
or switching layouts clears temporary highlights and checks the newly
mounted findings against the reader's grant. Neither action seeks the
session or edits its filters.

## Choose the layout per paragraph

```tsx
import type { InlineChart, ReportParagraph } from 'vizfootprint/studio/report';
import { layerAddress } from 'vizfootprint/def';

const charts = new Map<string, InlineChart>([
  ['shelves', {
    table: 'books', label: 'Books by shelf',
    rowIds: books.map(row => row.id),
    render: ({ highlighted }) =>
      <Bars rows={books} domain={[0, 100]} highlighted={highlighted} />,
  }],
  [layerAddress('ledger', 'loans'), {
    table: 'loans', label: 'Loans by month',
    rowIds: loans.map(row => row.id),
    render: ({ highlighted }) =>
      <Bars rows={loans} domain={[0, 100]} highlighted={highlighted} />,
  }],
]);

const paragraphs: ReportParagraph[] = [
  { id: 'introduction', noteCommitId: introduction },
  { id: 'rush', noteCommitId: longReading, layout: 'sticky', stickyTop: 12 },
  { noteCommitId: comparison, layout: 'below', columns: 2 },
  { noteCommitId: threeMeasures, layout: 'below', columns: 3 },
  { noteCommitId: matchedPair, repeat: 'citation', columns: 2 },
];

const report = <ReportPane open={showReport} session={session} access={access}
  charts={charts} paragraphs={paragraphs} signal={controller.signal} />;
```

`Bars` is the host's read-only figure. The map is an inventory of eligible
charts. Registering a chart never makes it appear by itself. Give a
paragraph its own `charts` map to use another authorized snapshot or scale.
For comparisons, choose matching units and a common domain.

| Option | Result |
| --- | --- |
| `layout: 'auto'` | One figure sits beside the words. Two or more sit below them. This is the default. |
| `layout: 'beside'` | The words and a group of figures sit side by side when the reading column has room. |
| `layout: 'sticky'` | Keep the figures visible until the reader reaches the next section. See below. |
| `layout: 'below'` | The words span the full width above the figures. |
| `columns: 1 \| 2 \| 3` | Limit the figures in a row. The default is three. The actual width can force fewer. Narrow readers put the words first. |
| `repeat: 'view'` | Each paragraph has its own instance of each cited view. Multiple links to that view in one paragraph share the instance. This is the default. |
| `repeat: 'citation'` | Each phrase gets its own figure, even if two phrases cite the same chart. Only its own copy lights up. |

Each renderer receives `highlighted` row IDs and `citation` identifying the
paragraph, slot, reference index, view and cited commit. A shared figure takes
its first reference in reading order as its identity. Do not infer identity
from a label or a measurement. The registry must describe exactly the rows
and individual marks the host is authorized to show. Use stable, unique,
string keys and supply the source `version` and `extent` where applicable.

## Keep figures in view while scrolling

Use `layout: 'sticky'` for a note with several paragraphs about the same
chart. Separate paragraphs with a blank line. Write the reference spans
against the original text, including those line breaks. An optional host
`id` on each paragraph lets a table of contents link to a section, such as
`#rush`. Give each section a different ID.

The figure column follows the words until the end of that note. On narrow
screens the title comes first and the figures can stay above the prose.
Set `--vzf-report-paper` to the opaque background of the reading pane.
For a toolbar, set `stickyTop` to its height in pixels.
The reader sizes against the nearest scrolling pane and the viewport.
Figures that take more than 45% of a narrow screen or 85% of a wide one,
including the inset, scroll with the text. Without `ResizeObserver` the
reading order stays usable. No scroll handler seeks or changes the session.

## Highlight a read-only desk figure

For an `InlineChart` whose renderer uses the desk, pass its cited address and
IDs into the existing `DeskFigure`. Only that address's `desk.hoverPortOf`
receives the controlled light. Other cells and the live hover keep their own
state. Use a view bound to the immutable cited figure.

```tsx
render: ({ highlighted, citation }) => (
  <DeskFigure view={figureView} charts={deskCharts} show={[cellId]}
    highlighted={{ viewId: citation.viewId, ids: highlighted }} />
)
```

## Export an authorized static copy

[Try the fixed-size desk example](static-desk.md). Give `DeskFigure` a
`cellWidth` in pixels to render each cell immediately. `cellHeight` defaults
to 190. Both dimensions must be finite and positive. Omit `cellWidth` for
the usual responsive layout. The chart renderer must itself support the
server. A nested component that measures its DOM after mounting will still
be empty in a static export.

```tsx
import { renderToStaticMarkup } from 'react-dom/server'
import { renderStaticReport } from 'vizfootprint/studio/report'

const html = await renderStaticReport({ session, access, charts, paragraphs }, renderToStaticMarkup)
```

Authorize export separately. Pass immutable chart registrations with
server-renderable, read-only figures such as fixed-size SVGs. A component
that waits for browser layout cannot supply a static drawing. The exporter
uses the same row checks as the interactive reader. It prints a numbered
figure with the cited IDs lit for each verified phrase. It leaves failed
references as text and includes the reason. There are no slide controls
in the exported article. A changed session, revoked grant or withdrawn
citation during preparation invalidates the export. Once downloaded a copy
cannot be recalled. Treat it as disclosed data and protect it accordingly.
The supplied renderer must evaluate the element synchronously during export.
Retaining the element for later rendering will fail.

## When a phrase stays plain

The host authorizes the note and the visible rows of each chart. Keep the
grant and chart registry immutable. Abort the supplied signal when closing
or revoking access, and install new options for the next authorized snapshot.
The reader additionally checks each point against its saved source and the
current grant. Under the default point rules an old unstamped point, changed default table, retargeted
bookmark, missing key, stale version, multiple active filters or ambiguous
row leaves that link inactive with an explanation. A chart with no verified
references stays out of the report.

A saved condition written without a group digest or read without group
access yields `no-position`. An unstamped point or a retargeted bookmark can
yield `unverified-source`. Preserve the original revision, default and
receiving tables, source versions and extents, saved conditions and ordered
checkpoint when restoring a board. Rebuilding a definition with the same
field names cannot establish the original citation on its own.
The complete table must fit 10,000 rows.
When a cited bookmark is forgotten or restored, the reader retires the
old result and checks the finding again, including any outstanding reads.
Renaming a bookmark or editing an unrelated one leaves the highlight in
place. A verified reference locates a mark. The author still needs to verify the
words and numbers.

## Offline Blog and Slides (experimental)

Use `renderOfflineStory` when a recipient needs one HTML file without an app,
server or network. Give it only approved text and PNGs. The reader shows the same
findings in order as an article or one slide at a time. It includes the highlights
visible at capture. Its charts are fixed snapshots. For hover, data queries or
new selections, open the linked report in your application.

```ts
import { renderOfflineStory, type OfflineFinding } from 'vizfootprint/studio/report';
import { downloadHtml } from 'vizfootprint/studio/make';

function share(findings: OfflineFinding[], stillApproved: () => boolean) {
  const html = renderOfflineStory({
    title: 'Where did queues grow?', theme: 'light', fitToScreen: true, colors: { brand: '#165e55' }, findings,
  });
  if (stillApproved()) downloadHtml(document, html, 'queues.html');
}
```

Set `fitToScreen: true` to start Slides with **Fit to screen** pressed.
The controls stay outside the measured frame. The finding shrinks as a unit
when needed, including its captions. Turn the option off in the reader for
larger text and scrolling. Blog, print and the no-script fallback keep their
normal size. Without ResizeObserver the reader offers scrolling only.

For a mounted React reader, import `SlideViewport` from
`vizfootprint/studio/report`. Give the parent a definite height and use
`min-height: 0` on intermediate flex or grid items. For example, the second
row below occupies the space remaining after the toolbar wraps.

```tsx
import { SlideViewport } from 'vizfootprint/studio/report';

<div style={{display:'grid', height:'100dvh', gridTemplateRows:'auto minmax(0,1fr)'}}>
  <nav>{controls}</nav>
  {fit ? <SlideViewport>{finding}</SlideViewport> : <div style={{overflow:'auto'}}>{finding}</div>}
</div>
```

Use one read-only finding with responsive figures. Keep hover outlines out
of layout, reserve the same space for highlighted images and avoid scrolling
to a mark inside `[data-vzf-slide-fit]`. Keep the control for switching back
to natural size available even on a short screen.

Each finding has a title, text, optional focus and linked captions, and one or
two charts. Put the finding first. For each chart supply a title, subject,
statistic, scope, window, unit, an image from
[`captureConversationPlot`](../conversation/README.md#capture-one-plot-experimental)
or another trusted PNG producer, and preferably descriptive alt text.
Use matching units and scales for a side-by-side comparison. The renderer
does not rescale captured pixels. Add an optional brand and light or dark
theme. Three or six digit hex overrides use the paper, surface, ink, inkSoft,
line, brand and brandTint roles.

Allow 1–256 findings, up to 65,536 characters per text field, 8 million
per PNG data URL and 32 million for combined finding markup. Invalid input
throws. Image format checks cannot attest to content or permissions. Recheck
the exact saved revisions and export rights before capture and immediately
before download. A recipient can copy the file and retain it after revocation.
No conversation history, resolver, session or credentials are required.
The Blog works with scripts disabled. With scripts enabled, use the format
buttons and ArrowLeft, ArrowRight, Home or End for slide navigation.
