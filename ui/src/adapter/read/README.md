# Snapshot readers

Start at [snapshot.ts](snapshot.ts). Live and polled inputs both use the field readers here before [finalize](finalize.ts) assembles a snapshot. Keep each field reader independent of React, HTTP and DOM state.

Copy the session's facts. A missing field stays absent. A malformed chart note remains available to the renderer that explains its refusal. See projection tests in `projection.test.ts` and encoding tests in `encoding.test.ts`.
