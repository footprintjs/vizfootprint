# Reopen a map at the year a person saw

In the synthetic example North has four sites in 2024 and eight in 2025.
West has nine in 2024 and no observation in 2025. Its boundary stays on
the map in both years. Only the three measured rows can support a finding.

## Link the views

Give each observation a unique row ID. Use a stable region field to join
the rows to shapes. Set `linkDefault: 'none'` and declare three point links.

| Source | Response | Target |
| --- | --- | --- |
| Year | Filter | Map |
| Year | Filter | Bars |
| Map | Mirror | Bars |

Use [DataTime](../period/README.md) for the year and `useViewInteractions`
for each view. Let each chart's `keep` filter the rows and `selection`
draw the outline. The unlinked trend keeps all three observations.
Previewing 2025 leaves the recorded year alone. Confirming it adds one step.

## Follow a saved finding

1. Enable `recordNoteGroups` when creating the session. Bookmark the
   selected North region in 2024 and cite the bookmark in a `viz.note` span.
   The region and period together identify the observation.
2. Record map removal as a layout change and honor that layout on render.
   Save an ordered history checkpoint. Reopen it with `restoreOrderedHistory`,
   the same data revision and the digest trusted by the host.
3. Give `readNoteCitation` a fresh grant for the restored session, including
   both selection fields, the keyed rows and `allowGroups`. The note resolves
   to the 2024 row while the dashboard still shows 2025. A West selection
   in 2025 returns `missing`. Leave that phrase unhighlighted.
4. A click on the [history rail](../../time/README.md) restores the recorded
   year, layout and selection. Check current access before mounting each
   chart. Prepare [fresh measurements](../../pointer/README.md) after
   render. A pointer from the later year must be refused.

When map access ends, withdraw the citation grant and dispose the old
assistant. Rebuild the [dashboard context](../../chartContext/README.md)
for the still permitted bars and change the period control's revision.
The pending preview cancels and the reader can still point to North's bar.

From the repository root, run
`npx vitest run ui/src/compose/geography/replay.test.ts` with Chromium installed.
