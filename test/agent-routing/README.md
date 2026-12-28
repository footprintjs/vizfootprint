# Which agent call made a change

Run `npm ci`, then `npm run install:demo-agent` and `npm test -- test/agent-routing` from the root.
The [private host](../../demo-agent/host.ts) imports AgentFootprint from its own locked install.

[The test](sanctioned-path.test.ts) runs a real agent with a scripted model. It
gives the run ID and the call ID that AgentFootprint reports to `src/why`, and
checks that `why()` finds that exact call. A call that never ran is answered as
missing. No model, network or timer is needed.
