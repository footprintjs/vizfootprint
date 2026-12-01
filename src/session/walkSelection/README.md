# Native walk custody

At construction the native session registers its active-walk lookup and original
log in a private owner. Admission and final delivery resolve the current record
through that owner’s canonical index. A successful native walk grants membership
to that exact canonical commit only after its publication finishes. The indexed reader can locate that commit and inspect a
bounded set of individual IDs. It never clones the log or the ID array. Replay and
direct log writes do not confer membership.
