# Saved column arrangements

[schema.ts](schema.ts) defines the layout keys. [codecs.ts](codecs.ts) converts values to and from the session's layout record. [columns.ts](columns.ts) applies a saved arrangement to the schema and again to the returned window.

[menu.ts](menu.ts) supplies available edits and [words.ts](words.ts) describes each edit. Keep the key column visible and report missing names once, as in `columns.test.ts`.

## Which changes enter history

Scrolling reads another window of the same order. A sort changes which row comes first for every future window, including a replay. Hiding and reordering columns change the columns requested. Freezing columns preserves which ones stay on screen as a reader scrolls.

Record each edit through `navigate` under `layout:sheet:<viewId>`. Each of `sort`, `hidden`, `order` and `frozen` has its own latest value at the current cursor. An arrangement affects presentation only and leaves filters, counts and the data comparison unchanged. The session view writes through `setSheetArrangement` and reads the active values from `SessionViewState.layouts`.

## Encoding values

Use the shared JSON reader for all four properties. It preserves names such as `a,b`, missing-value order and multiple sort keys across polling and replay. Keep human-readable wording in the cause's intent. Sheet values always use JSON. The cockpit also reads its historical joined-string format for older dashboard orders.

Run `../arrangement.test.ts` and `../arrangement.integration.test.ts`.
