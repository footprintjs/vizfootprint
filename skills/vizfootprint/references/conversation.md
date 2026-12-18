# Build a temporary conversation dashboard

Import `createConversationDashboard`, `addResult` and `readPanel` from
`vizfootprint/conversation`. Use the goal from the current tool call. Match
the requested time window, population, units and statistic to an authorized
result. Use one revision stream per logical result. Reject incomplete pairs
and aggregate values offered as raw observations.

Send every completed authorized revision to `addResult`, including
an empty delivery. Never reuse earlier values as the current answer.
A histogram requires individual rows labeled `Observed`. A relationship
requires both units. Pass the active conversation separately to the
optional grid in `vizfootprint/studio/conversation`.

When reopening a saved pin, call `inspectPanel(state, pin, resolve)`.
Use current evidence for current questions. Mark historical evidence
explicitly. A missing or denied result must leave a gap. The host creates
the workspace citation and supplies a fresh resolver for the Story.
Use `ConversationFigure` only with its authorized view. Rerender when
access changes. See the installed Studio conversation README.

Run `node examples/conversation.mjs` from the installed package root.
For lasting dashboard changes, require [viewer approval](grid.md).
