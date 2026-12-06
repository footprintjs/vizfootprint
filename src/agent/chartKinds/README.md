# Chart discovery

A host opts in when it creates the agent port. To inspect the built-in table, call the tool by name.

```ts
const port = vizAsTools(session, { chartKinds: true });
const { charts } = await port.call('viz.chart_kinds', { kind: 'table' });
```

An empty argument object lists all built-in kinds. The table factory requires `columns` and optionally accepts `idField` and `labels`. The image factory requires `picture` and optionally accepts `heldVersion`; it binds no channel. Renderer option names describe what the host can supply to its UI factory. This read is independent of dashboard data.

Start in `catalog.ts`. Its channel requirements come from the built-in encoding rules. A channel marked optional may be omitted by the chart proposer. A bar and a histogram list `group` as optional and discrete: bound, the bar draws its groups side by side and the histogram overlays them as outlines, at most eight groups. Zero-guide axes apply to linear numeric scales. The `intervalBrushScales` list describes the x scales on which a stock renderer can land a horizontal interval in the session. For scatter and point, a date is a valid x binding, but the stock drag returns numeric endpoints that the session refuses for a date column. Both list only `quantitative`. A line over dates lands date-string endpoints and lists `temporal` too. A host can inspect its own definition and mounted renderer separately for dashboard-specific behavior.

`rendererOptions.ts` names the host factory inputs. The UI contract test checks them against the public factory signatures, including required fields. Point uses the scatter renderer. A layered view uses the entries for its individual marks, except `warningPlacement`: a layered view takes it once, on the layered renderer's options, because its marks share one warning list.
