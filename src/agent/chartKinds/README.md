# Chart discovery

A host opts in when it creates the agent port. To inspect the built-in table, call the tool by name.

```ts
const port = vizAsTools(session, { chartKinds: true });
const { charts } = await port.call('viz.chart_kinds', { kind: 'table' });
```

An empty argument object lists all built-in kinds. The table factory requires `columns` and optionally accepts `idField` and `labels`. Renderer option names describe what the host can supply to its UI factory. This read is independent of dashboard data.

Start in `catalog.ts`. Its channel requirements come from the built-in encoding rules. A channel marked optional may be omitted by the chart proposer. Zero-guide axes apply to linear numeric scales. Brush scales describe a horizontal interval on the x axis. A host can inspect its own definition and mounted renderer separately for dashboard-specific behavior.

`rendererOptions.ts` names the host factory inputs. The UI contract test checks them against the public factory signatures, including required fields. Point uses the scatter renderer. A layered view uses the entries for its individual marks.
