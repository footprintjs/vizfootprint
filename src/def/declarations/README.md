# Definition contracts

[dashboard.ts](dashboard.ts) connects the input types for [tables](table.ts), [absence](absence.ts), [relations](relations.ts), [encodings](encoding.ts) and [capabilities](capability.ts). [runtime.ts](runtime.ts) describes what a session receives after validation and assembly. [saved.ts](saved.ts) describes the selections and bookmarks each dashboard owns.

Import these contracts through [types.ts](../types.ts). Runtime intent defaults and the set of allowed verbs share [one module](intents.ts) and a parity test in `intents.test.ts`.
