# Build a temporary conversation dashboard

Import `createConversationDashboard`, `addResult` and `readPanel` from
`vizfootprint/conversation`. Use the goal from the current tool call. Match
the requested time window, population, units and statistic to an authorized
result. Use one revision stream per logical result. Reject incomplete pairs
and aggregate values offered as raw observations.

Check `conversationResultIssue(result)` before adding the result. Use the
optional grid in `vizfootprint/studio/conversation`. Pass an authorized
resolver and rerender when the grant changes. Save a finding with its
exact panel pin. Recheck that pin when reopening it, including in a Story.
A missing result must leave a gap.

Run `node examples/conversation.mjs` from the installed package root.
For lasting dashboard changes, require [viewer approval](grid.md).
