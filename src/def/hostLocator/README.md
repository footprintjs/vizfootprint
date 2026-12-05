# Host locators

A host adapter receives the same plain locator the definition revision names. Start with `admission.ts`, shared by table and resource validation. Standalone validation only checks the input. A builder keeps the admitted declarations and seals their locators before naming the definition or opening an adapter.

`plain.ts` walks stored data fields using property descriptors, so checking a nested getter or custom serializer never calls it. The canonical reader enforces the library’s existing size, depth and cycle limits. The adapter interprets field names and values. [Public example](../../source/README.md#a-host-owned-carrier)

The shared traversal in `../../detach/walkPlain.ts` visits each locator
container once, including shallow-frozen ones. For example, validation leaves
the child of `Object.freeze({ key: { value: 'a' } })` writable. Building also
seals that child before handing the locator to the host adapter.
