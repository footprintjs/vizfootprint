// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { rowReporter } from '../../contract/drawnRows.js';
import { admitCsv } from './access.js';

it.each(['retained', 'retired'] as const)('keeps the %s grant state after a nested notification', condition => {
  const issued = Symbol();
  let current: symbol | undefined = issued;
  let notify: (() => void) | undefined;
  const lookup = vi.fn(() => {
    const observed = current;
    const pending = notify;
    notify = undefined;
    pending?.();
    return observed;
  });
  const sources = { samples: 'first' };
  const access = admitCsv({ table: 'samples', version: 'first', grant: issued, currentGrant: lookup }, { sources })!;
  const mount = document.createElement('div');
  access.observe(mount, () => rowReporter(mount)!(() => ({ columns: ['x', 'y'], coordinates: [] })));
  const record = () => ({ provenanceSource: 'host' as const, viewId: 'plot', revision: 'r1', commit: null,
    sources, resources: {}, warnings: [], exportedAt: '2026-01-01T00:00:00Z' });

  const write = access.writer(() => {
    // A notification arrives while the final grant lookup is answering.
    notify = () => {
      if (condition === 'retired') current = undefined;
      const subsequent = access.writer(record);
      if (condition === 'retired') expect(subsequent).toBeUndefined();
      else expect(subsequent).toBeTypeOf('function');
    };
    return record();
  })!;

  if (condition === 'retained') {
    expect(write()).toMatch(/\nx,y$/);
  } else {
    expect(write).toThrow('current row grant');
    current = issued;
    const priorCalls = lookup.mock.calls.length;
    expect(write).toThrow('current row grant');
    expect(lookup).toHaveBeenCalledTimes(priorCalls);
  }
});
