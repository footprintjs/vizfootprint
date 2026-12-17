# Renderer protocol

[version.ts](version.ts) owns version compatibility. [capabilities.ts](capabilities.ts) names the operations a renderer can offer. The [handshake](handshake.ts) supplies resources once per mount, while [state](state.ts) describes the next picture and its current [selection](selection.ts).

Change [renderer.ts](renderer.ts) when the host and renderer exchange a new operation. Check the capability against the [conformance suite](../checks/README.md) and retain major version tests in `version.test.ts`.
