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

Load `FindingReport` from `vizfootprint-studio/report` only when displaying the report. Resolve each phrase against its own saved chart and table. Withhold the highlight if the saved evidence cannot be verified. Test two phrases with equal values on different charts, keyboard focus, a missing row, and unchanged viewer selection and cursor after focus leaves.
