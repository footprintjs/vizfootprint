# Follow a selection across tables

[Session operations](../README.md) · [Argument and result types](../../types/README.md)

[Travel](travel.ts) handles declared relationships. [Near values](near.ts)
come from rows visible to the source. [Resolve](resolve.ts) applies them
to the destination.

[Versions](versions.ts) and the [fold](fold.ts) determine when those
values are stale. Missing evidence for one relation must leave other
independently verified relations usable.

Run `npm test -- src/session/runtime/relations/travelMissingNear.session.test.ts` to check missing source fields on one relation.
