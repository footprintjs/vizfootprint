# Session interface

[Source adapters](sources.ts) accept either an in-process session or a polling host. Both expose the same [view methods](contract.ts) through [createSessionView](../sessionView.ts).

Preserve the distinction between a refused action, an accepted action and a request that had nothing to change. [Outcomes](outcomes.ts) also describes partial application of a saved selection. Native tests in `native.test.ts` cover calls against a session object.
