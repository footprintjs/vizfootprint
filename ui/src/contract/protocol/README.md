# Renderer protocol

[version.ts](version.ts) owns version compatibility. [capabilities.ts](capabilities.ts) names the operations a renderer can offer. The [handshake](handshake.ts) supplies resources once per mount, while [state](state.ts) describes the next picture and its current [selection](selection.ts).

Change [renderer.ts](renderer.ts) when the host and renderer exchange a new operation. Check the capability against the [conformance suite](../checks/README.md) and retain major version tests in `version.test.ts`.

## Mount, update and unmount

1. Call `mount(element, handshake)`. The renderer returns `hello`, `update` and `unmount`. Check the declared protocol, transforms and capabilities before binding. A major mismatch produces `protocol-version-mismatch`. Minor versions can add optional fields.
2. Supply rows, encodings, selection, hover, theme and size in `update(RenderState)`. The host owns aggregation and binning. A layered view receives callbacks bound to each layer address. A resource arrives with its version and bytes, separate from the rows.
3. Send data-space gestures through `emit`. Use `hover`, `reencodeRequest`, `navigate` and `onArrange` for their respective host requests. A renderer never constructs a selection clause itself.
4. Optional `bringIntoView(keys)` reveals rows in response to an existing selection without adding a history entry. Call `unmount()` to release the mount.

A capability must describe what this bound renderer visibly delivers. When a host asks for an unsupported operation, surface a typed gap. The underlying chart may support more features when used directly.
