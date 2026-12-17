# Renderer checks

[runConformance](../conformance.ts) runs the same steps in order and stops at the first failure. Each call creates a fresh [run](run.ts). The handshake stores a binding for later steps. A failed handshake must prevent any gesture.

- [Lifecycle](lifecycle.ts) checks the protocol and an ordinary gesture through the session.
- [Selections](selections.ts) tests compound, match and network gestures.
- [Layers](layers.ts) checks the addresses and the kinds actually emitted.
- [Navigation](navigation.ts) distinguishes recorded navigation from a camera move and verifies unmount.

Typed failures in `assert.test.ts` preserve the reason supplied by the step. The end-to-end cases are in `../conformance.test.tsx`.
