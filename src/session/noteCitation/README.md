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
cursor. In the default mode each cited commit must precede the note and hold one isolated point.
Its exact view or layer chooses the table. The reader uses its recorded
source version and growing extent, including calculated columns as they
stood at that commit. Inline tables report `version: null`.

To rule out duplicate keys the whole cited table must fit the 10,000-row
saved-read limit. Missing keys, ambiguous matches, replaced data, saved
conditions and off-path references return a refusal. A success contains
one row ID. It identifies the selected row, leaving numeric claims and the
presence of a matching visible mark for their respective readers to verify.
The call leaves the log, cursor and current filters in place.

## Verify a group of rows

Use `dashboard.createSession({ recordNoteGroups: true })` **before** the first
interaction. It includes the point option. Give only readers allowed to see
several row identities a grant with `allowGroups: true`. Check every field
with `allows` and every contributing view, table and key with `allowsRows`.
A reader without that grant still gets the single-point rules.

A position or bookmark uses the conditions standing at the cited step. A
`saved` mention uses the named conditions **on the data at the writing step**.
The latter returns the note commit as `commitId`. This differs from
`session.savedRows(id)`, which evaluates saved logic at the current view.
The authoring session stores a digest of the saved source, including the
dashboard revision, default table, creation identity and condition values.
No raw row list is added. Renaming is safe. A missing or replaced selection
cannot silently take the original's place.

Persist the authorized `session.saved()` records alongside the ordered history.
The ordered checkpoint includes bookmarks but **does not include** those
saved records. Keep both in the same protected transaction. Restore the
ordered checkpoint on the matching definition and then restore the saved
records, checking refusals and changed IDs before serving the report.

```ts
const restored = session.restoreSaved(storedPictures)
if (restored.refused.length || restored.reidentified.length) {
  throw Error('The saved pictures could not be restored with their original IDs')
}
if (!grant || grant.session !== session) throw Error('A current session grant is required')
grant = { ...grant, allowGroups: true }
const group = await readNoteCitation(session, noteCommitId, 0, access)
if (group.ok) showReference('Selected group', group.viewId, group.table, group.rowIds)
```

Use a current grant bound to the restored session and retire it on any policy
change. Earlier notes without a stored digest stay unverified. Points,
intervals and sets on **one** keyed table can be intersected. A layer can
use a second table. A group mixing tables, a two-column selection or a
walk has no verified target here. The cited step chooses the receiving
view. For a named set its first condition chooses the view.

The complete table at the cited extent must fit `SAVED_ROWS_LIMIT`
(10,000). A duplicate key anywhere can light a different row, even when
only 53 of 315 rows were picked. An incomplete scan, a missing key or a
changed version fails the reference. No partial set is highlighted.
When the user wants magnitudes or an aggregate, check those separately.
A set of matching keys verifies membership only. Try the
[complete saved group example](https://github.com/footprintjs/vizfootprint/blob/v11.1.0-beta.2/studio/src/report/saved-group.md)
to see a note reopened and exported from a fresh session.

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
each mounted finding. For group citations also subscribe to
`observeNoteSelections(session, changed)` to retire a saved selection on
forget. Restoring an identical saved selection cannot revive an in-flight
read from before that removal. Start a new read. The reader never substitutes the current chart selection.
