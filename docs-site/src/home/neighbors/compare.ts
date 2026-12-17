import Benchmark from './worker.ts?worker&inline';
import type { compare } from './benchmark.ts';
import { strategies, type Comparison } from './query.ts';
import { fmt } from './sample.ts';

const ms = (value: number) => value === 0 ? '—' : value < .01 ? '<0.01' : value.toFixed(2);

export function comparison(root: HTMLElement) {
  const button = root.querySelector<HTMLButtonElement>('#compare')!;
  const status = root.querySelector<HTMLElement>('#comparison-status')!;
  const table = root.querySelector('table')!;
  let active: Worker | undefined;

  function reset() {
    active?.terminate();
    active = undefined;
    button.disabled = false;
    table.hidden = true;
    button.textContent = 'Compare strategies';
    status.textContent = 'Time the same query with all four settings on this device.';
  }

  function run(request: Comparison) {
    reset();
    const fail = () => {
      reset();
      status.textContent = 'This browser could not run the comparison.';
    };
    try {
      const worker = active = new Benchmark();
      status.textContent = 'Checking each result against your selection…';
      button.disabled = true;
      worker.onerror = () => { if (active === worker) fail(); };
      worker.onmessage = ({ data }: MessageEvent<ReturnType<typeof compare>>) => {
        if (active !== worker) return;
        reset();
        if (!data) {
          status.textContent = 'The returned point IDs or order differed. Timings withheld.';
          return;
        }
        const body = table.tBodies[0]!;
        body.replaceChildren();
        for (const row of data) {
          const tr = body.insertRow();
          for (const value of [strategies[row.strategy], strategies[row.used], ms(row.initial), ms(row.median)]) {
            tr.insertCell().textContent = value;
          }
        }
        table.hidden = false;
        button.textContent = 'Run again';
        const n = request.expected.length;
        status.textContent = 'All four matched · ' + fmt(n) + (n === 1 ? ' result' : ' results') +
          ' in the same order · ' + fmt(data[0]!.batch * 5) + ' repeats per setting.';
        const trigger = button.getBoundingClientRect();
        if (trigger.top >= 0 && trigger.bottom <= innerHeight) table.scrollIntoView({ block: 'nearest' });
      };
      worker.postMessage(request);
    } catch {
      fail();
    }
  }

  return (request?: Comparison) => {
    reset();
    button.disabled = !request;
    if (!request) status.textContent = 'Pin a point or drag a box to compare search strategies.';
    button.onclick = () => request && run(request);
  };
}
