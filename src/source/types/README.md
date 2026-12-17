# Source and resource contracts

Use source for a table and resource for a stream or file. The refusal module records why a capability or request was unavailable. The caller controls authorization and storage.

[refusal](refusal.ts) · [resource](resource.ts) · [source](source.ts)

## What a carrier receives

A declaration specifies three independent facts. `format` identifies the bytes, `via` selects the carrier and `at` locates the content. Treat the locator as plain data and keep credentials in the authorized host adapter.

Table input is decoded into rows. A resource such as a structure file, geometry or font stays versioned bytes and skips row decoding. Both use the same carrier contract. Keep filtering in `DataProvider` above this layer so the carrier never receives a selection clause.
