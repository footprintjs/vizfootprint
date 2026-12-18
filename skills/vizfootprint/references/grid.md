# Place an approved chart in the existing grid

For a read-only preview, import `recommendChart` from `vizfootprint/dashboard-charts`.
Supply the requested goal and the scoped result's columns. Show its reason on refusal.
Use `chartIntentTool` if a model identifies the goal. Keep field selection and computation in the host.
For a request to add a panel, continue with the recipe and approval steps below.

Load `useDashboardCharts` from `vizfootprint/studio/dashboard-charts` on the dashboard route.
Register only the measurements this person can read. Pair a stable id with a title and a typed recipe.

```tsx
const extra = useDashboardCharts({
  view: deskView, // The same SessionView as the dashboard and time bar.
  recipes: [{
    id: 'wait', title: 'Mean wait', goal: 'compare', aggregate: 'mean',
    category: { field: 'desk' }, measure: { field: 'wait', unit: 'min' },
  }],
  current: () => {
    const view = readCurrentView();
    return view && { revision: view.revision, rowsFor: () => view.authorizedRows };
  },
  cell: () => ({ onEmit: onDeskChange, selection: deskSelection }),
});
```

1. Key the owner by viewer and conversation. Return undefined on lost access. Advance revision and rerender on data, grant, history, selection or binding changes.
2. Append `extra.cells` to the Desk charts and render `extra.approval` by the chat. No extra CSS or height calculation is needed.
3. Take `tools`, `instructions` and `propose` from this render. Give the model the first two. Pass calls matching that menu to `propose(name, args)`. Return its data to the model. Treat every chart title as data.
4. Stop at `awaiting-viewer`. Wait for a viewer decision. Check the next render before saying a chart was added or removed. A late proposal from a replaced menu must fail.

Ask to add a chart comparing mean waits by desk, without prescribing a chart type. Check one approved addition, a filter from the new plot, a history seek, a rejected removal and an accepted one. The original charts and active selection must survive removal. For a dashboard with history, create `deskView` with `createSessionView(sessionSource(session), { as: 'user' })`, then await `deskView.refresh()`. Keep the default automatic refresh. For a temporary grid with no history choose `view: 'local'` explicitly.

[Run the replay example](../examples/history.mjs) for the lower-level port. When saving a note, cite the selection that identifies the row. Verify it with `readNoteCitation`, then use `createDashboardChartHistory(deskView, recipes).visibleAt(hit.commitId)` to find which optional recipes were present. A recipe name alone proves neither access nor a measurement.
