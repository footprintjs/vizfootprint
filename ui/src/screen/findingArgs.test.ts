// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { checkFindingArgs, screenFindingTool } from './index.js';

it('checks the six finding choices without reading a dashboard or returning any model text', () => {
  expect(typeof document).toBe('undefined');
  const subjects = screenFindingTool().inputSchema.properties.subject.enum;
  for (const subject of subjects) {
    const extra = subject === 'mark' ? { mark: 'm1' } : subject === 'leaders' ? { chart: 'c1' } : {};
    expect(checkFindingArgs({ subject, ...extra })).toEqual({ ok: true });
  }
  for (const subject of ['mark', 'selection', 'previous']) {
    const args = subject === 'mark' ? { subject, mark: 'm1' } : { subject };
    expect(checkFindingArgs({ ...args, against: 'leader' })).toEqual({ ok: true });
    expect(checkFindingArgs({ ...args, peerLabel: 'Unverified' })).toEqual({ ok: true });
  }
  for (const subject of ['text_only', 'clarify']) {
    expect(checkFindingArgs({ subject, chart: 'c1', against: 'ignored' })).toEqual({ ok: true });
  }
});

it('limits diagnostics to fixed argument names, even for unknown keys and unreadable inputs', () => {
  const get = vi.fn(() => { throw Error('secret'); });
  const trap = new Proxy({}, { ownKeys() { throw Error('secret'); } });
  const malformed = [null, [], 'string', 0, trap];
  const unknown = ['id', 'toString', '__proto__', 'secret'.repeat(1000)];
  for (const input of malformed) {
    expect(checkFindingArgs(input)).toEqual({ ok: false, reason: 'bad_arguments', key: 'arguments' });
  }
  for (const key of unknown) {
    const input = Object.defineProperty({ subject: 'selection' }, key, { enumerable: true, get });
    expect(checkFindingArgs(input)).toEqual({ ok: false, reason: 'bad_arguments', key: 'unknown' });
  }
  for (const key of Object.keys(screenFindingTool().inputSchema.properties)) {
    for (const descriptor of [{ get }, { value: '' }, { value: 3 }, { value: null }]) {
      const input = Object.defineProperty({ subject: 'selection' }, key, { enumerable: true, ...descriptor });
      expect(checkFindingArgs(input)).toEqual({ ok: false, reason: 'bad_arguments', key });
    }
  }
  expect(get).not.toHaveBeenCalled();
});

it('binds both sides to the advertised histogram vocabulary', () => {
  const mode = { histograms: true };
  for (const subject of ['largest_value', 'most_frequent']) {
    const args = { subject, chart: 'c1' };
    expect(checkFindingArgs(args)).toMatchObject({ ok: false, key: 'subject' });
    expect(checkFindingArgs(args, mode)).toEqual({ ok: true });
    expect(checkFindingArgs({ subject }, mode)).toMatchObject({ ok: false, key: 'chart' });
    for (const key of ['against', 'peerLabel', 'mark'])
      expect(checkFindingArgs({ ...args, [key]: 'leader' }, mode)).toMatchObject({ ok: false, key });
  }
});
