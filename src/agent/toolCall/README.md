# Tool call

What one call of a tool does with its arguments and its answer: the checks on
the arguments, the typed result, and the projection of what the session
answered. `../vizAsTools.ts` composes these and keeps the routing.

| File | Owns |
|---|---|
| `shapes.ts` | The payload shape checks `buildAction` uses: a filter range (`filterRangeIssue`: the library's rule for a new act's two ends, `src/data/rangeEnd.ts` · `copyRange` then `newRangeIssue`, the door's own copy judged once — each end a finite number, a documented ISO date string, `null`, or `{ "exclusive": v }` to leave `v` out, one kind, the low end not above the high end; this door adds only that a date OBJECT is no end a JSON call can send, and every refusal names what is wrong before the rule), a cell's fields and its sides (`cellValuesIssue`: an array side is the same range rule, `filterRangeIssue`, with the side named), a plain value, a walk. |
| `action.ts` | `actionBuilder(source)`: holds `causeFor` and `buildAction`, which turns `dispatch` arguments into a `DispatchAction` or an error sentence. A refused `filter.range` or cell `values` says its fault first, then the rule (`FILTER_RANGE_RULE`, `CELL_VALUES_RULE`). |
| `signature.ts` | `signatureIssue`: refuses a `describe` record that an agent signs as a person. The stricter rules for an agent's words, a basis and never a cause, are read by the signature, so another one would lift them. |
| `ownVerb.ts` | `forkArguments`, `bookmarkArguments`, `analyzeArguments`: what the `fork`, `bookmark` and `declare_analysis` tools hand to `dispatch`. Their own verb and the arguments they list, each read by name; the caller's arguments are never spread. `analyzeDeclaration`: the `def` (a builtin record, as data — anything else is refused in words) and `table` a `declare_analysis` call adds to its own `analyze` act; the `dispatch` tool's `analyze` verb reads neither. |
| `whyTarget.ts` | `coerceWhyTarget`: the `why` tool's `target` as a `WhyTarget`, or an error sentence. |
| `lensArgs.ts` | `readLensArgs`: the `of` and `since` arguments of `whats_here`. |
| `results.ts` | The public result types of `dispatch` and `propose_chart`. |
| `project.ts` | `dispatchProjector(projectAnalysisResult)`: holds `projectDispatch` and `projectAnalysis`, the `DispatchResult` as the port serves it. |
| `proposeChart.ts` | `proposeChartCall(session, source)`: holds `callProposeChart`, the `propose_chart` route. |

Three of these functions read values that belong to one port (`source`,
`session`, the analysis projector). Each sits inside a small function that
takes those values and returns it, so the port builds each one once:

```ts
const buildAction = actionBuilder(source);
const action = buildAction({ verb: 'bookmark', label: 'before the filter' });
```

`../vizAsTools.ts` re-exports `readLensArgs` and the result types. The other
names are for this folder and the facade; none is exported from `../index.ts`.
