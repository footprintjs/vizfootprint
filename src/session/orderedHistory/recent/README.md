# Recent acts preview

The agent host explicitly opens `openRecentActs(history)` from `vizfootprint/agent`, registers its optional descriptor, and uses the returned owner to admit one real local `MessagePort` for one reader. The ordinary `vizAsTools` handler provides the existing tool menu. A host that uses the new descriptor routes it through `prepare` and `send`, where ready bytes stay private until the original endpoint has current cut authority.

Use `connect(reader, endpoint)` and `authorize(route, cut)` with the exact trusted ordered-history witnesses and fixed permission data. Supply the model's small JSON argument object as text to `prepare(route, args)`. It returns an opaque one-use handoff. The trusted owner calls `send` after its last wait. Rotate the grant or reconnect through this same owner before any further send. A same-route stale handoff can return the fixed unavailable response. A superseded endpoint is dropped.

Every reply, ready or unavailable, opens with `"schema":"viz.recent-acts","version":1`. The name is plain and the version is its own field (see `../README.md`, "Names and versions").

Native identity admission precedes metadata and value projection. The first slice grants the full cut and considers at most 256 indexed positions, 20 newest acts, and 8,192 UTF-8 bytes. Returned value markers have their own permission, and exact remainder needs permission for the complete cut's count. Ordinary forward pending delivery and acknowledgement use their own existing reader and store.
