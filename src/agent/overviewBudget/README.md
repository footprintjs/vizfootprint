# Bounded overview replies

`vizAsTools(session, { overviewMaxBytes, readPosition })` enables a compact UTF-8
reply budget for normal overview reads. The host grants the overview and the
size of its authorized requested parts with `overviewPartSizes: true`. Rotate
and permanently retire that grant when effective access changes. The host also
binds the response to the current reader and authorizes actual transport sends.

The overview reader retains its scoped memo and authorizes a prepared reply
before installing any proposed complete position. The planner builds the
ordinary whole projection, its delta or a standalone partial. Part selection
reserves the envelope and omission rows before retaining whole values. The
port returns a detached object measured with compact JSON. Packing work does
not change the overview materializer or the separately enrolled acts reader.

Use `applySurfaceDelta(held, reply, { budgetedOverview: true })` for the opted-in
port and retain only its complete answer. The first call can pass `undefined`.
The helper recognizes a complete replacement and exact-position delta. A
partial or refusal leaves the existing baseline untouched. Oversized parts
remain named in omission metadata. Future item readers own their retrieval.

The ordinary form, `applySurfaceDelta(held, reply)` without options, rebuilds
nothing from a reply or a held answer that carries `overviewCoverage`. For a
reply whose value is `complete` or `delta` its sentence names this form, which
takes both. For any other value it says only that the reply is read as it is:
this form does not make a whole answer from a partial reply either. For a held
answer that carries the field, under a delta that carries none, it says to ask
the delta's own port for a whole answer, and names no form. Both forms ask
whether two answers were made by one session of one definition, and whether
every omitted part is declared `unchanged-since`, through the same functions
in `../admitDelta.ts`. Each compares the position itself: this form takes
`basis.readPosition` alone.
