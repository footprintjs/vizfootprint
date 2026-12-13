# Print the cited rows with a desk figure

Run this example on Node 24 with the three matching packages, React and
React DOM. The desk and make entries also use the StoryDeck peer.
Install it with `npm install storydeck@npm:footprint-storydeck@0.14.1`.
The chart reads the verified row IDs through the same hover port as an
interactive desk. Its dimensions come from the export, so it can draw
without a browser. Here the reader may see every row of a fictional chart.
Check grants and the intended audience before releasing a real export.

```js
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { vizAsTools } from 'vizfootprint/agent'
import { openDesk } from 'vizfootprint-studio/make'
import { DeskFigure } from 'vizfootprint-studio/desk'
import { reportFromNotes, renderStaticReport } from 'vizfootprint-studio/report'

const rows = [{ id: 'a', size: 'S' }, { id: 'b', size: 'S' }, { id: 'c', size: 'L' }]
const opened = openDesk({
  actors: { sizes: { actor: 'user' } },
  data: { items: { key: 'id', rows } }, defaultTable: 'items',
}, { session: { recordNoteGroups: true } })
if (!opened.ok) throw Error(opened.refusals.join(' '))
const { session, view } = opened.desk
const picked = await session.dispatch({
  verb: 'select', viewId: 'sizes', field: 'size', value: 'S',
  cause: { requestedBy: 'user', computedBy: 'user' },
})
if (!picked.ok) throw Error('The selection was refused')
const saved = session.saveSelection('Small', { live: 'all' })
if (!saved.ok) throw Error(saved.rejected)
const tool = vizAsTools(session, { notes: true })
const note = await tool.call('viz.note', {
  text: 'Two small items', refs: [{ saved: saved.saved.id, span: [4, 9] }],
})
if (!note.ok) throw Error('The note was refused')
await view.refresh()

const grant = { session, reader: 'user', revision: 'r1', allowGroups: true,
  allows: () => true, allowsRows: () => true }
const access = { as: 'user', currentGrant: () => grant }
const paragraphs = reportFromNotes(session, access, { include: id => id === note.note })
const cells = desk => [{
  id: 'sizes',
  render: ({ width, height }) => h('svg', { width, height },
    rows.map(({ id }, i) => h('circle', { key: id, cx: 30 + i * 80, cy: 50, r: 12,
      fill: desk.hoverPortOf('sizes').hovered?.has(id) ? 'orange' : 'grey' }))),
}]
const charts = new Map([['sizes', {
  table: 'items', rowIds: rows.map(row => row.id), label: 'Items by size',
  render: ({ citation, highlighted }) => h(DeskFigure, {
    view, charts: cells, columns: 1, cellWidth: 240, cellHeight: 100,
    highlighted: { viewId: citation.viewId, ids: highlighted },
  }),
}]])
const html = await renderStaticReport({ session, access, paragraphs, charts }, renderToStaticMarkup)
view.dispose()
if (!html.includes('<svg width="240" height="100">') || html.split('fill="orange"').length !== 3)
  throw Error('Expected two highlighted circles')
```

For a saved checkpoint, see [reopening a grouped selection](saved-group.md).
