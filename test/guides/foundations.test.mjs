import { expect, it } from 'vitest';
import { foundationSummary } from '../../scripts/guides/foundations.mjs';
import { read } from './fixture.mjs';

const tasks = read('./docs/dashboard-tasks.md');

const sample = `Bookmark <!-- foundations -->

## Dashboard foundations
| CTX1 | Released | Context | 6.4.0 |
| F1 | Open | Resize | Check collapse and reveal. |

## More
| F2 | Open | Unrelated | Outside the checklist. |`;

it('keeps the bookmark current and changes only its line when a task ships', () => {
  expect(foundationSummary(tasks)).toBe(tasks);
  for (const state of ['Open', 'Testing', 'Merged', 'Released']) {
    const input = sample.replace('F1 | Open', 'F1 | ' + state);
    const output = foundationSummary(input);
    expect(output).toContain(state === 'Released' ? '2 released · 0 remaining' : '1 released · 1 remaining');
    expect(output.slice(output.indexOf('\n'))).toBe(input.slice(input.indexOf('\n')));
  }
});

it('rejects missing or ambiguous task records', () => {
  expect(() => foundationSummary(sample.replace('## Dashboard foundations', '## Missing'))).toThrow(/Missing/);
  expect(() => foundationSummary(sample.replace('F1', 'CTX1'))).toThrow(/CTX1/);
  expect(() => foundationSummary(sample.replace('Open', 'Unclear'))).toThrow(/F1/);
  expect(() => foundationSummary(sample.replace('Check collapse and reveal.', ''))).toThrow(/F1/);
  expect(() => foundationSummary(sample + '\n<!-- foundations -->')).toThrow(/bookmark/);
});

it('keeps all original context findings and six follow-ups visible', () => {
  for (const id of ['CTX1', 'CTX2', 'CTX3', 'CTX4', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6']) {
    expect(tasks).toContain('| ' + id + ' |');
  }
});

it('counts measurement and pointer work until each release lands', () => {
  const extra = '| M1 | Testing | Measure | Run checks. |\n| PTR1 | Merged | Highlight | Package pending. |';
  const list = sample.replace('## More', extra + '\n## More');
  expect(foundationSummary(list)).toContain('1 released · 3 remaining');
  expect(foundationSummary(list.replace('Testing', 'Released').replace('Merged', 'Released')))
    .toContain('3 released · 1 remaining');
});
