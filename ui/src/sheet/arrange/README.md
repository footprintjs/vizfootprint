# Saved column arrangements

[schema.ts](schema.ts) defines the layout keys. [codecs.ts](codecs.ts) converts values to and from the session's layout record. [columns.ts](columns.ts) applies a saved arrangement to the schema and again to the returned window.

[menu.ts](menu.ts) supplies available edits and [words.ts](words.ts) describes each edit. Keep the key column visible and report missing names once, as in columns.test.ts in `columns.test.ts`.
