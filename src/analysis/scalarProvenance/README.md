# Scalar provenance

Use `readRecordedScalar(snapshot, key, name)` from `vizfootprint/calculations`
inside a scalar analysis's `defineAnalysis` output callback. It returns
`undefined` for absent or nonscalar state. On success return the output
object intact.

Before any output callback, Viz retains the native run identity and immutable
commit array. A bound output can name a kernel key only when the value folded
from that key's recorded writes equals the output. If a callback transforms
the value, write the final scalar in the chart to give it a recorded source.
Plain or transformed outputs still serve their value. Without proven kernel
evidence `why` reports the existing `kernel-key-unresolved` miss.

The key stays private to the output and its run. The existing Foottrace slice
continues to own writer selection and evidence limits.
