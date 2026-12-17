# Reopen two cited items in one report

This example selects two items, saves a paragraph and reopens the same IDs
in a fresh session. Copy the block into `saved-group.mts` in a project with
matching core, UI and Studio packages plus React and React DOM. Run
`node saved-group.mts` on Node 24. It needs no service or model. A successful
run leaves a printable article in `html`. Items a and b carry the word
“cited” and item c remains unmarked.

The example authorizes the entire fictional three-row chart for export.
In a real app, authorize that disclosure and the prose separately. Read the
checkpoint digest and identity from trusted storage. Keep the saved pictures,
ordered checkpoint and corresponding data revision together. Each new session
here uses a fresh dashboard because sessions of one dashboard share a store.

```ts
import { buildDashboard } from 'vizfootprint/def'
import { vizAsTools } from 'vizfootprint/agent'
import {
  openOrderedHistory, restoreOrderedHistory, readNoteCitation, type NoteCitationGrant,
} from 'vizfootprint/session'
import { reportFromNotes, renderStaticReport, type InlineChart } from 'vizfootprint/studio/report'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const rows = [
  { id: 'a', size: 'S', quantity: 13 },
  { id: 'b', size: 'S', quantity: 8 },
  { id: 'c', size: 'L', quantity: 21 },
]
const fresh = () => buildDashboard({
  meta: { title: 'Inventory' }, defaultTable: 'items',
  data: { items: { key: 'id', rows } }, actors: { sizes: { actor: 'user' } },
}).createSession({ recordNoteGroups: true })
const identity = { stream: 'inventory', generation: '1', dataRevision: 'snapshot-1' }
const writer = fresh()
const history = openOrderedHistory(writer, identity)
const picked = await writer.dispatch({
  verb: 'select', viewId: 'sizes', field: 'size', value: 'S',
  cause: { requestedBy: 'user', computedBy: 'user' },
})
if (!picked.ok) throw Error('The selection was refused')
const named = writer.saveSelection('Small', { live: 'all' })
if (!named.ok) throw Error(named.rejected)
const written = await vizAsTools(writer, { notes: true }).call('viz.note', {
  text: 'Two small items', refs: [{ saved: named.saved.id, span: [4, 9] }],
})
if (!written.ok) throw Error('The note was refused')
const pictures = writer.saved()
const { body, sha256 } = await history.checkpoint()

const { session } = await restoreOrderedHistory(fresh, identity, body, sha256)
const { refused, reidentified } = session.restoreSaved(pictures)
if (refused.length || reidentified.length) throw Error('The saved IDs changed')
let grant: NoteCitationGrant | undefined = {
  session, reader: 'user', revision: 'policy-1', allowGroups: true,
  allows: (view, field) => view === 'sizes' && field === 'size',
  allowsRows: (view, table, key) => view === 'sizes' && table === 'items' && key === 'id',
}
const access = { as: 'user' as const, currentGrant: () => grant }
const paragraphs = reportFromNotes(session, access)
const hit = await readNoteCitation(session, paragraphs[0]!.noteCommitId, 0, access)
if (!hit.ok || hit.rowIds.join(',') !== 'a,b') throw Error('Unexpected evidence')
const chart: InlineChart = {
  table: 'items', label: 'Quantity by item', rowIds: rows.map(row => row.id),
  render: ({ highlighted }) => h('ul', null,
    rows.map(({ id, quantity }) => h('li', { key: id },
      h('meter', { min: 0, max: 24, value: quantity, 'aria-label': id }),
      ' ', id, ' ', quantity,
      highlighted.includes(id) ? h('strong', null, ' cited') : null))),
}
const report = { session, access, charts: new Map([['sizes', chart]]), paragraphs, agentName: 'Guide' }
const html = await renderStaticReport(report, renderToStaticMarkup)
grant = undefined
if (html.split('<strong> cited</strong>').length !== 3) throw Error('Expected two highlighted bars')
```

The HTML is a static copy. Its meter bars use ordinary browser elements so
the chart needs no measurements or interaction handlers. For a live reader,
pass `report` to [`ReportReader`](README.md#build-from-an-existing-session)
before clearing the grant. Revoke the grant and abort the reader's signal
when the viewer loses access. A copy already exported remains disclosed.
