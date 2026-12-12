const bytes = packet => Buffer.byteLength(JSON.stringify(packet), 'utf8');
export function comparison(first, delta, fullAfter, read) {
  const blue = read.marks.find(m => m.label === 'Blue');
  const chart = read.charts.find(c => c.chart === blue.chart);
  return [
    '# One click, two charts', '',
    'The [mounted example](../examples/dashboard.mjs) uses two synthetic bar charts. Clicking **Blue** changes the queue outline. The region chart remains unchanged.', '',
    '| Message | Charts sent | Cursor | UTF-8 bytes |', '| --- | --- | --- | --- |',
    '| First full description | ' + first.charts.length + ' | ' + first.cursor + ' | ' + bytes(first) + ' |',
    '| After click with confirmed history | ' + delta.changed.length + ' | ' + delta.cursor + ' | ' + bytes(delta) + ' |',
    '| Same click without history | ' + fullAfter.charts.length + ' | ' + fullAfter.cursor + ' | ' + bytes(fullAfter) + ' |', '',
    'The update saves **' + (bytes(fullAfter) - bytes(delta)) + ' bytes** for this message. Sizes use compact JSON for descriptions alone. Model tokens, other messages and tool replies are separate.', '',
    'A separate `chart_context` call returned **Blue at ' + blue.measure + ' ' + chart.unit + '** with outline `' + blue.outline + '`. The axis maximum alone cannot identify which bar reached that value. Use the new snapshot and mark ID for pointing.', '',
    'The test mounts the charts in a simulated DOM, clicks a real rendered button and checks that [applying the update](../examples/turns.mjs) reconstructs the full second description exactly.', '',
    '[First message](../payloads/first.json) · [Changed chart only](../payloads/delta.json) · [Full second message](../payloads/full.json)',
  ].join('\n');
}
