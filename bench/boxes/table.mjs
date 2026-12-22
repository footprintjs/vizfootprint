/** `results.json` as one markdown page: the controls first, then one row for each step and size. */
const n = (value) => value.toLocaleString('en-US');
const size = ({ nodes, boxes, edges }) => `${n(nodes)} nodes, ${n(boxes)} boxes, ${n(edges)} edges`;

export function tableOf({ node, platform, cpu, generatedAt, reps, controls, sizes }) {
  return `${[
    `node ${node} · ${platform} · ${cpu} · ${generatedAt}`,
    '',
    `Medians of ${reps} runs after one warm-up, with the 95th percentile in brackets.`,
    '',
    controls.live
      ? `Controls: a block of ${controls.clockAskedMs} ms read ${controls.clockReadMs} ms, and four times the rows cost more.`
      : `**CONTROL FAILED. Every number below is void.** A block of ${controls.clockAskedMs} ms read ${controls.clockReadMs} ms; four times the rows cost more: ${controls.grows ? 'yes' : 'no'}.`,
    '',
    `| step | ${sizes.map(size).join(' | ')} |`,
    `|---|${sizes.map(() => '---:|').join('')}`,
    ...sizes[0].phases.map(({ phase }, at) => `| ${phase} | ${sizes.map(({ phases }) => `${n(phases[at].ms)} ms (${n(phases[at].p95Ms)} ms)`).join(' | ')} |`),
    '',
    ...sizes.map((it) => `With ${size(it)}: the first map holds ${n(it.first.nodes)} places and ${n(it.first.edges)} lines, the map inside one box ${n(it.inside.nodes)} places and ${n(it.inside.edges)} lines.`),
  ].join('\n')}\n`;
}
