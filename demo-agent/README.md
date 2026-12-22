# Dashboard demo with an agent

From the repository root, first build VizFootprint and then install the private host.

```sh
npm ci --strict-peer-deps
npm run install:demo-agent
npm run typecheck:demo-agent
npm test -- test/agent-routing
npm run demo:agent
```

The server listens on this computer only. To let others on your network open it,
start it with `VIZ_DEMO_HOST=0.0.0.0 npm run demo:agent`. There is no login, so
anyone who can reach that address can then use your Claude key. Others open it at
your computer's address. To let them use a name, put that name in `VIZ_DEMO_HOST`.
The server answers only its own page and lets no other site show that page in a
frame, so another website open in your browser cannot use the key.

The second install uses the lock in this folder. AgentFootprint and the debugger
live here. Local links reuse the root engine, Foottrace, context and React packages.
Reinstall this demo after changing the root graph. To regenerate the demo lock
after an intended dependency change, run
`npm install --prefix demo-agent --package-lock-only --strict-peer-deps --ignore-scripts --install-links=false`
after the root install and check both locks. The private demo dependencies stay outside the VizFootprint archive.

The [routing integration](../test/agent-routing/README.md) imports the real host
through [routing-host.ts](routing-host.ts). Each consumer can supply its own scorer.

`server.mjs` serves the dashboard. Its `GET /api/state` route calls
`src/core.ts` for the state at the session’s current cursor.

To follow a selection, read `activeSelections` for live picks and
`clearedSelections` for remembered clears. For example, clearing a bar’s
category pick returns its previous category and the clearing commit ID
(`clearedBy`). A view that has never had a selection appears in neither list.
Seeking back to the live pick shows it in `activeSelections` again.

An assistant built over a port that advertises `chart_kinds` forwards that read with the port’s advertised name. For example, a host can enable chart discovery on a custom namespace and the assistant can ask which inputs the table renderer takes.
