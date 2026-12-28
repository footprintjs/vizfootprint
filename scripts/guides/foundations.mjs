// Keep the table of docs/dashboard-tasks.md as the only source for the bookmark counts.
export function foundationSummary(page) {
  const bookmark = /^.*<!-- foundations -->$/gm;
  if (page.match(bookmark)?.length !== 1) throw Error('Expected one foundations bookmark.');
  const section = page.split(/^## Dashboard foundations$/m)[1]?.split(/^## /m)[0];
  const rows = section?.match(/^\| [A-Z]+\d+ \|.*$/gm) ?? [];
  const ids = new Set();
  let released = 0;
  for (const row of rows) {
    const [, id, status, finding, evidence] = row.split('|').map(cell => cell.trim());
    if (ids.has(id) || !finding || !evidence || !['Open', 'Testing', 'Merged', 'Released'].includes(status)) {
      throw Error('Check the foundation task row for ' + id);
    }
    ids.add(id);
    if (status === 'Released') released++;
  }
  if (!ids.size) throw Error('Missing dashboard foundation tasks.');
  return page.replace(bookmark,
    `**[Dashboard foundations](#dashboard-foundations)** · ${released} released · ${ids.size - released} remaining for release <!-- foundations -->`);
}
