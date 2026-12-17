# Session types

Use the [public interface](../contract.ts) to find a method and
[types.ts](../types.ts) to see which types the session exposes.
These files contain the individual declarations. The [runtime map](../runtime/README.md)
links to the code that enforces them.

| Contract | Declarations |
| --- | --- |
| Issue a request and handle its outcome | [Actions](actions.ts), [dispatch](dispatch.ts), [refusals](gaps.ts) |
| Connect a renderer and describe a dashboard | [Adapters](adapters.ts), [overview](overview.ts), [views](views.ts) |
| Read data and selections | [Tables](tables.ts), [queries](query.ts), [selections](selection.ts), [reaching clauses](clauses.ts) |
| Move through history | [Time](time.ts), [paths](paths.ts), [replay](replay.ts), [saved selections](saved.ts) |
| Analyze rows and propose a chart | [Analyses](analysis.ts), [chart proposals](chart.ts) |

When adding a result, keep the failure reason available to the caller.
Check the matching [operation and its tests](../runtime/README.md) before
changing a shape used by a saved session.
