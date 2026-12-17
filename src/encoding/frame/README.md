# Shared chart axes

[domains.ts](domains.ts) folds per-layer values using the resolution and zero policy from [policy.ts](policy.ts). [marks.ts](marks.ts) describes what each mark can draw. [limits.ts](limits.ts) supplies the refusal text for unsupported inputs. [gestures.ts](gestures.ts) decides which scales and marks accept a selection.

The order test in `domains.test.ts` and the frame suite in `../frame.test.ts` run without a renderer.
