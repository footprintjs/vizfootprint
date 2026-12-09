# Browser read registration

`vizfootprint/browser` registers two bounded reads on an existing `VizToolsPort`.
It uses only the port's `tools` and `call`, so a host's own port object needs
no `prepare` here. It captures the port method and native names. It serves fresh, compact data
for live scalar point selections and path names. It has no runtime import from
the full agent entry. The separate entry lets a browser host enroll an
existing port without adding the native dispatcher or its dependencies to
the registration bundle.

- `index.ts` owns installation, lifetime and grant checks at entry and return.
- `routes.ts` owns both request shapes, native arguments and result projections.
- `ownData.ts` reads and copies the supported own-data values without getters.
- Tests exercise the real port and the registrar's refusal and cleanup paths.

The host permanently retires the captured grant on revocation, recipient
replacement or changes to the authorized view. Regrant creates a new generation
and a new registration. Registration disposal is synchronous and any supplied
removers run once. The host still owns catalog entries for which it returned no
remover and authorization at the actual transport send.

The full projection must be authorized by the host before enrollment. The
limit of 8,192 UTF-8 bytes applies to the returned compact JSON, after native
resolution. Unsupported selection rows withhold the entire reply.
