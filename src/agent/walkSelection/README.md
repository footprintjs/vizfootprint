# Exact walk selection reads

A trusted host opens `openWalkSelectionReader(session, { overviewMaxBytes, currentGrant })`
for one authenticated reader and one immutable grant. The host retains the
registration and routes only its two descriptors. Use separate registrations or
tool namespaces when serving the ordinary Viz or path-event ports.

The restricted `whats_here` takes `{ of: ["activeSelections"], viewId }`. Its partial
reply carries the count, first up to three IDs and canonical commit ID for an
authorized active native walk. The full grant is independent. Start
`selection_value` with `{ viewId, commitId }`, then request `{ read, offset }`
until `next` is null. Starts and retries must use the current authorization. A
replacement of the active selection can leave a historical value readable
when the host still allows that exact commit.

Pass bounded JSON argument text to `call` or `prepare`. The descriptors describe
the decoded arguments. This boundary rejects raw objects, keeping their
accessors and proxy traps outside the reader. The host controls its own input
parsing. A page has at most 256 attempted indexed reads and 8,192 UTF-8 bytes,
with a one-record handle and independent summary grant. Pages use original
JSON scalar identity. Dates, nonfinite numbers, negative zero and excessive
IDs or headers cannot form a lossless complete result. If any page refuses,
discard the incomplete assembly.

`call` checks the live grant and exact captured slot immediately before
returning. A host can also `prepare` (at most two pending tickets), then
`send(ticket)` into the registration's private one-response inbox and
`receive()` that confirmed delivery. `discard(ticket)` frees an unused ticket.
The inbox is the local recipient boundary. A network adapter with its own
enqueue boundary requires its own qualification. The host must retire the old
registration with `dispose()` at withdrawal or replacement before enrolling
another. Observing a changed, absent or failed grant also retires the old
registration. Confirmed delivery remains in custody of its original recipient.

Preparing a reply admits the read first and projects it only then. The host checks
the current state again before it releases any prepared bytes. The shared overview wire helper bounds and detaches each finished reply. Ordinary
tools, scalar history and event paging have separate contracts.
