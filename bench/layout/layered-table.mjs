/** `layered-results.json` as one markdown page: the controls first, then one row for each shape and size. */
const n = (value) => value.toLocaleString('en-US');

export function layeredTableOf({ node, platform, cpu, generatedAt, reps, cap, controls, rows }) {
  return `${[
    `node ${node} · ${platform} · ${cpu} · ${generatedAt}`,
    '',
    `Medians of ${reps} runs after one warm-up. A step is one node, or one layer an edge goes down. Processor time is beside the wall clock because other work on the machine disturbs it less.`,
    '',
    controls.live
      ? `Controls: a block of ${controls.clockAskedMs} ms read ${controls.clockReadMs} ms, and every shape costs more when it grows.`
      : `**CONTROL FAILED. Every number below is void.** A block of ${controls.clockAskedMs} ms read ${controls.clockReadMs} ms; every shape costs more when it grows: ${controls.grows ? 'yes' : 'no'}.`,
    '',
    '| shape | nodes | edges | layers | steps | wall | processor | per step | the layout |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---|',
    ...rows.map((r) => `| ${r.shape} | ${n(r.nodes)} | ${n(r.edges)} | ${n(r.layers)} | ${n(r.steps)} | ${n(r.wallMs)} ms | ${n(r.cpuMs)} ms | ${n(r.usPerStep)} µs | ${r.steps > cap ? 'refuses' : 'draws'} |`),
    '',
    `The ceiling is ${n(cap)} steps (\`LAYERED_STEP_CAP\`).`,
  ].join('\n')}\n`;
}
