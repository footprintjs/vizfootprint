# `src/desk` — how the shell is put together

The argument for the desk is in [`../../README.md`](../../README.md). This is the
map of the files, for whoever is about to change one.

| file | one job |
|---|---|
| `types.ts` | THE CONTRACT — `DeskProps`, `DeskProjection`, `DeskChart`, and the law they encode. Read this first; every other file here is an implementation of a line in it. |
| `Desk.tsx` | the shell: the session's lifetime, the top strip (the library's time bar, with Present; the path pill only once there are two paths), the persistent [selection strip](https://github.com/footprintjs/vizfootprint/blob/v11.0.0-beta.1/ui/src/panels/README.md#selection-strip) under it, the band, the aside, the menu, the reports (the saved selections are one), presenting as a slideshow. The only file that knows the whole. |
| `projection.tsx` | the session → `DeskProjection`. Every field is a projection or an act, except the dashboard's hover (`hover`, `setHover`, and `hoverPortOf(address)`, a chart's port on the table that address draws), which is neither because it is never recorded; nothing here re-derives a fact from the log. A view's window (`windowOf`: `views[].window` and `windowNote`, as the session served them) is copied across, so a made line draws the window an agent set and its reset records the whole range (`../make/cells.tsx`). |
| `linking.ts` | which saved selections the notes cite, handed to the library's `usePhraseLinking` with the desk's hover, so a note's phrase and the charts light each other. |
| `prose.tsx` | the words plane, drawn: a view's slots with their author and staleness, the dashboard summary, the drafts. |
| `notes.tsx` | the Text tool: notes as cells, opened-not-committed. `Desk.tsx` hands them to the host's `notes(desk, own)` combinator when it passes one (the `reports` shape), so a host with its own notebook takes them out of the band (`() => []`, and the `text` item out of `menu`) rather than drawing each note twice. |
| `figure.tsx` | the pinned figure — `pickFigureCells`, its refusal sentence, `FigureGrid`, `DeskFigure`. Shared by the Story tab and the story page. |
| `tokens.ts` | Desk colour and spacing defaults and local overrides. |
| `WindowReadout.tsx` | the default status line — a screenshot that answers its own layout question. |
| `panels/` | the four report bodies whose words are the desk's: `SilencesPanel`, `ProposalsPanel`, `DataPanel` (the workbook, and the two acts over it — add a column, cut a table), `PathsPanel`, plus `StoryPanel` and the post it memoizes. |

## Desk colours

The proposal chip reads the theme's ink and agent tint. Its buttons use
ink on the control surface. Selected tabs use the same tint and foreground
as Workspace. Supply matching pairs when customising just the Desk, for
example `tokens={{ draftInk: '#301800', draftBg: '#ffe9cc' }}`. The
other pairs are `ink` and `paper`, and `tabInk` and `tabOn`.

## Five rules for changing anything in here

1. **Before adding a prop, ask which session call already answers it.** If one
   does, the desk should be reading it, not being told it. `types.ts`'s header
   says why.
2. **A panel whose words are about the DATA belongs to the host.** The silences
   panel is the line: the desk draws the groups and owns the restraint (a group
   with nothing in it says "none this week" rather than vanishing), and the host
   supplies both the groups and the sentence explaining what its own vocabulary
   means, because no shell can know that.
3. **A new report or menu item goes into `ownReports` / `ownMenu` in
   `Desk.tsx`** (and a note cell into `useNoteCells`, which the `notes`
   combinator receives the same way), in the position it should hold by default — the host combinator
   receives that list and may reorder it, so the default order is a real design
   decision and not an accident of insertion.
4. **The Data tab asks the SESSION which tables are here.** `DataPanel` builds
   one sheet port per table the cursor can see — `data.table` first, then every
   Sources row an act cut (`row.derived !== undefined`) — and calls
   `DeskData.sheet(columns, table)` once for each, keyed on the schemas. It
   keeps no list of its own: a table an act cut appears and disappears with the
   cursor, and a list written here would be the one that went stale. A cut
   table's sheet is drawn with `version={null}` — nothing vouched for those rows
   — and with no `viewId`, no `onSelect` and no `onSort`, because those are acts
   on a view nobody declared.
5. **A cell's ✕ follows its CLAUSE, not its id.** They are usually the same
   address and `clauseId` may be left off. They are not the same for a layered
   chart: its marks belong to a layer, so the clause lands at `viewId~layerId`
   while the cell is registered under the frame. A cell that does not say so is
   the one cell on the band whose live selection has no way to be cleared.

   ```tsx
   // the node-link is registered as the frame and selects under its nodes layer
   { id: 'net', clauseId: layerAddress('net', 'nodes'), render }
   ```

### Check selection and replay layout

The [browser test](https://github.com/footprintjs/vizfootprint/blob/v11.0.0-beta.1/studio/src/desk/selectionGeometry.test.ts) drives a real session through
a bar press, a time brush, disclosure, clear and replay. It compares the
chart grid and both cells on desktop and phone. To repeat the test against
the built core, UI and Studio packages, run
`node test/native-mark-browser/selection.mjs` from the repository root.

## Select the records behind a plotted mean

A host cell can use `useViewInteractions` with the desk's session view.
Pass the chart props first and the desk's hover port last so the chart
shares previews with notes and respects the highlighted rows in a
[report figure](../report/README.md). Forward `desk.readOnly` on every
render. Present mode and pinned figures keep the recorded selection
while withholding the picker and emitter.

This example uses a view named `years` with numeric fields `year` and
`pages`, and a unique string field `id`. The rows supplied to the plot
and the session must use the same keys. In the dashboard definition, use
`data: { books: { rows: books, key: 'id' } }` and bind the `years` view
to the `books` table. A column named `id` alone does not declare a key.

```tsx
import { createPointIndex } from 'vizfootprint/interaction';
import { VizLine, useViewInteractions, type SessionView } from 'vizfootprint/ui';
import { Desk, type DeskCharts } from 'vizfootprint/studio/desk';

const books = [
  { id: 'b1', year: 1955, pages: 120 },
  { id: 'b2', year: 1971, pages: 96 },
  { id: 'b3', year: 1971, pages: 400 },
  { id: 'b4', year: 1988, pages: 210 },
];
const data = books.map(book => ({ at: book.year, value: book.pages, rowIds: [book.id] }));
const nearby = { field: 'id', createIndex: createPointIndex };

const charts: DeskCharts = desk => {
  const { chart } = useViewInteractions(desk.view, 'years', {
    nearby, readOnly: desk.readOnly,
  });
  return [{ id: 'years', render: size => <VizLine {...size} {...chart}
    data={data} encoding={desk.shown.years} hover={desk.hoverPortOf('years')} /> }];
};

export function BookDesk({ view }: { view: SessionView }) {
  return <Desk view={view} charts={charts} />;
}
```

Focus **Select by nearest**, then press Right once to preview 1971.
That dot represents the mean of two books, 248 pages. Press Enter to
record one match on `b2` and `b3`. Seeking back to the step restores
both IDs. Hover and arrow movement alone leave the journal unchanged.
For numeric keys, supply `nearby.cells` to resolve the plotted IDs back
to their original typed values.
