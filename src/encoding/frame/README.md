# Shared chart axes

[domains.ts](domains.ts) folds per-layer values using the resolution and zero policy from [policy.ts](policy.ts). [marks.ts](marks.ts) describes what each mark can draw. [limits.ts](limits.ts) supplies the refusal text for unsupported inputs. [gestures.ts](gestures.ts) decides which scales and marks accept a selection.

The order test in `domains.test.ts` and the frame suite in `../frame.test.ts` run without a renderer.

## The caller chooses the rows

`ViewEncodingDecl.frame` declares the resolution for each channel. The frame folds the values of the contributing layers into one shared domain. The fold takes values only and cannot infer which filters produced them.

- For `basis: 'rows'`, the adapter reads each layer's window. For `'table'`, it reads the table without active selection clauses. The returned frame reports that basis.
- Remove measurements excluded by their governing state column before calling this fold. A missing radius does not exclude a measured period in the same row.
- Skip nulls, undefined values, nonfinite numbers and shapes incompatible with the scale. If no layer supplies a usable value, omit the channel's domain. An invented interval would misrepresent the data.

The renderer receives the resulting frame on each update. A node-link chart uses it to place nodes and edge endpoints on the same scale.
