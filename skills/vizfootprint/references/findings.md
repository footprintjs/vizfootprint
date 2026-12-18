# Save a finding

Enable notes only where the host authorizes writing.

```js
const port = vizAsTools(session, { as: 'agent', notes: true });
const note = noteFromMarkers(answer, commitByStep);
if (note.unlinked.length) throw Error('Check missing evidence before saving');
const result = await port.call('viz.note', { text: note.text, refs: note.refs });
if (!result.ok) throw Error('The note was refused');
```

Both helpers come from `vizfootprint`. Build `commitByStep` from confirmed session results. A transient mark ID expires and cannot serve as a citation. Persist the authorized checkpoint separately and wait for the host to confirm storage before promising a saved story.

Load `FindingReport` from `vizfootprint/studio/report` only when displaying the report. Resolve each phrase against its own saved chart and table. Withhold the highlight if the saved evidence cannot be verified. Test two phrases with equal values on different charts, keyboard focus, a missing row, and unchanged viewer selection and cursor after focus leaves.

## Show the same evidence as slides and a scrolling article

Enable `recordNoteCitations: true` when opening the authoring session, before picking the first point. Make one paragraph per finding. One finding can cite several views or no chart. Keep the actual chart addresses, stable row keys, versions and units. Use a shared scale for comparable measures and verify each reader grant again after reopening.

Load `ReportReader` from `vizfootprint/studio/report` on demand. Pass `session`, `access`, `charts` and `paragraphs` to both modes. Each paragraph takes the saved `noteCommitId` and an optional column limit. Use `mode="slides"` with controlled `index` and `onIndexChange`, or `mode="read" template="scroll"` for sticky figures. The default groups repeated citations to one view within the paragraph. Use `repeat: 'citation'` for separate instances. Only cited, verified figures appear. Equal values across two charts do not establish a pair. Before claiming they describe the same event, require a shared record or a checked join at the right grain and time. Otherwise name the evidence needed to test the connection. Neither presentation changes the dashboard cursor.

## Share an offline Story (experimental)

Check permission for every exact saved revision. Capture each read-only
figure with `captureConversationPlot` from `vizfootprint/studio/conversation`.
Pass only approved captions and PNGs to `renderOfflineStory` from
`vizfootprint/studio/report`. Recheck before handing off the HTML file.
Blog and Slides reuse fixed highlights. Live queries stay in the host.
See the offline example in `studio/src/report/README.md`.
