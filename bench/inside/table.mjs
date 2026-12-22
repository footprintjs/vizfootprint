/** `results.json` as one markdown page: the controls first, then one row for each step and size. */
const n = (value) => value.toLocaleString('en-US');
const size = ({ nodes, boxes, edges }) => `${n(nodes)} nodes, ${n(boxes)} boxes, ${n(edges)} edges`;

export function tableOf({ node, chromium, platform, cpu, generatedAt, reps, controls, sizes }) {
  return `${[
    `Chromium ${chromium} · node ${node} · ${platform} · ${cpu} · ${generatedAt}`,
    '',
    `Medians of ${reps} runs after one warm-up, with the 95th percentile in brackets.`,
    '',
    controls.live
      ? `Controls: a block of ${controls.clockAskedMs} ms read ${controls.clockReadMs} ms, and opening the chart on twice the rows costs more.`
      : `**CONTROL FAILED. Every number below is void.** A block of ${controls.clockAskedMs} ms read ${controls.clockReadMs} ms; opening the chart on twice the rows costs more: ${controls.grows ? 'yes' : 'no'}.`,
    '',
    `| step | ${sizes.map(size).join(' | ')} |`,
    `|---|${sizes.map(() => '---:|').join('')}`,
    ...sizes[0].steps.map(({ step }, at) => `| ${step} | ${sizes.map(({ steps }) => `${n(steps[at].ms)} ms (${n(steps[at].p95Ms)} ms)`).join(' | ')} |`),
    '',
    ...sizes.map((it) => `With ${size(it)}: the first map draws ${n(it.first.places)} places and ${n(it.first.lines)} lines, the map inside one box ${n(it.inside.places)} places and ${n(it.inside.lines)} lines.`),
  ].join('\n')}\n`;
}
