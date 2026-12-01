# Scalar provenance

An analysis can return `readRecordedScalar(snapshot, key, name)` from its
`readOutput` callback when its result is a scalar held directly under a recorded
state key. Import it from `vizfootprint/analysis`. The helper returns
`undefined` for absent or nonscalar state, so the callback still owns its
success and refusal rules. On success return the helper's output object intact.

Track computed or rounded results by writing the final scalar to a chart key
and reading that key. Existing callbacks may still return plain scalar
outputs. Their values continue to serve normally and `why` reports
`kernel-key-unresolved` when there is a snapshot but no bound key.

The key is private to the output and its snapshot. It adds no field to the
analysis result or recording. The session hands an admitted key to the
existing Foottrace-backed reader, which owns writer selection, missing
evidence, and limits.
