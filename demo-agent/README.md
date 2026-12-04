# Dashboard demo with an agent

`server.mjs` serves the dashboard. Its `GET /api/state` route calls
`src/core.ts` for the state at the session’s current cursor.

To follow a selection, read `activeSelections` for live picks and
`clearedSelections` for remembered clears. For example, clearing a bar’s
category pick returns its previous category and the clearing commit ID
(`clearedBy`). A view that has never had a selection appears in neither list.
Seeking back to the live pick shows it in `activeSelections` again.

An assistant built over a port that advertises `chart_kinds` forwards that read with the port’s advertised name. For example, a host can enable chart discovery on a custom namespace and the assistant can ask which inputs the table renderer takes.
