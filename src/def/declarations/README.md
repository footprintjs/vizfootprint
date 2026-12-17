# Definition contracts

[dashboard.ts](dashboard.ts) connects the input types for [tables](table.ts), [absence](absence.ts), [relations](relations.ts), [encodings](encoding.ts) and [capabilities](capability.ts). [runtime.ts](runtime.ts) describes what a session receives after validation and assembly. [saved.ts](saved.ts) describes the selections and bookmarks each dashboard owns.

Import these contracts through [types.ts](../types.ts). Runtime intent defaults and the set of allowed verbs share [one module](intents.ts) and a parity test in `intents.test.ts`.

## What can execute

`DashboardDef` carries the Mosaic-style `meta`, `config`, `data`, `params`, `plotDefaults` and view tree alongside VizFootprint's actors, capabilities, analyses, policy and default table. The definition layer leaves the rendering tree to the consuming renderer.

Treat declarative strings as data, including labels, IDs and metadata. Validate declared options against their allowlists. Developer-supplied analysis functions and the optional `fdr.gamma` callback are executable only through their typed host APIs. A string in a model-generated definition must never supply code.

Run `../buildDashboard.test.ts` for the complete build path.
