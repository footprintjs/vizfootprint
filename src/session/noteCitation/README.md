# Follow a saved note to a chart row

`readNoteCitation` in `vizfootprint/session` resolves one stored title or caption
reference. Pass the ID of the commit that wrote that slot and the reference’s
original index in its `refs` array. Use `dashboard.createSession({ recordNoteCitations: true })` before selecting
the points and writing the notes. The log then stores a point's dashboard revision,
default table and chart table, plus each referenced bookmark's original target
on the note. A rename preserves the link. Reusing the ID for another point,
changing the default table or replaying an unstamped point refuses the link.
An older reader may reject these optional log fields. Ordinary sessions omit them.

```ts
import { readNoteCitation, type NoteCitationGrant } from 'vizfootprint/session'

let grant: NoteCitationGrant | undefined = {
  session, reader: 'user', revision: 'policy-8',
  allows: (view, field) => view === 'nodeChart' && field === 'node',
  allowsRows: (view, table, key) =>
    view === 'nodeChart' && table === 'nodes' && key === 'id',
}
const access = { as: 'user' as const, currentGrant: () => grant }
const hit = await readNoteCitation(session, noteCommitId, 0, access)
if (hit.ok) {
  const phrase = caption.slice(...hit.span)
  showReference(phrase, hit.viewId, hit.table, hit.rowIds)
}
```

The host authorizes note disclosure separately. `currentNoteCitationGrant`
checks the current reader, session and revision before a display reads the note.
It does not grant access to the rows. Keep one immutable grant per
reader and session, replace it on policy change and clear it on revocation.
The reader checks the grant and both permissions again after the row read.
It adds no assistant tool. When reopening a saved session use
`restoreOrderedHistory` with the trusted checkpoint digest, stream, generation
and data revision, then grant access to that restored session.

The note must be on the active head path. The viewer can be at an earlier
cursor. Each cited commit must precede the note and hold one isolated point.
Its exact view or layer chooses the table. The reader uses its recorded
source version and growing extent, including calculated columns as they
stood at that commit. Inline tables report `version: null`.

To rule out duplicate keys the whole cited table must fit the 10,000-row
saved-read limit. Missing keys, ambiguous matches, replaced data, saved
conditions and off-path references return a refusal. A success contains
one row ID. It identifies the selected row, leaving numeric claims and the
presence of a matching visible mark for their respective readers to verify.
The call leaves the log, cursor and current filters in place.

## Keep an open reader current

Bookmarks are shared across sessions of a dashboard. The session head can
stay the same when another session forgets a bookmark and its ID is later
restored. `observeNoteBookmarks(session, changed)` calls `changed(id)` for
added, forgotten and restored targets after the edit. It returns a function
to unsubscribe for a native session, or `undefined` for an unknown session.
Renaming a bookmark or editing its description keeps the target intact.

Subscribe before the first read. For a cited ID, retire pending results,
clear the old highlight and read the original citation again under the
current grant. Unsubscribe on close. Studio’s linked report does this for
each mounted finding.
