import { expect, it, vi } from 'vitest';
import { digest } from '../undo/public.fixture.mjs';
import { fresh, pointer, portFor, read, recover } from './public.fixture.mjs';

it('withholds a checkpoint when its recorder becomes incomplete during hashing', async () => {
  const { history, session } = await fresh();
  const trusted = pointer(history);
  const earlier = await history.checkpoint();
  const pending = history.checkpoint();
  const failure = new Error('interrupted native switch');
  const fault = vi.spyOn(crypto, 'randomUUID').mockImplementationOnce(() => { throw failure; });
  try {
    expect(() => session.switchPath('main', 'agent')).toThrow(failure);
  } finally {
    fault.mockRestore();
  }
  await expect(pending).rejects.toThrow('path-origin recording is incomplete');
  const restored = await recover(earlier, trusted);
  expect(restored.length).toBe(1);
  expect(restored.session.cursor()).toBe('s1');
});

it.each([
  ['id', 'invalid-id', 'missing path origin identity'],
  ['by', 'unrecognized-actor', 'inconsistent path origin'],
])('rejects a checkpoint with an invalid switch %s before restoring attribution', async (field, value, message) => {
  const { history, session } = await fresh();
  expect(session.switchPath('main', 'agent').ok).toBe(true);
  const saved = await history.checkpoint();
  const data = JSON.parse(saved.body);
  data.entries.at(-1)[field] = value;
  const body = JSON.stringify(data);
  await expect(recover({ body, sha256: digest(body) }, pointer(history))).rejects.toThrow(message);
});

it('restores an unattributed switch beside a switch with a known actor at the same destination', async () => {
  const { history, session } = await fresh();
  expect(session.switchPath('main').ok).toBe(true);
  expect(session.switchPath('main', 'agent').ok).toBe(true);
  const restored = await recover(await history.checkpoint(), pointer(history));
  expect(restored.at(1)).toMatchObject({ kind: 'switch-path', by: 'unknown' });
  const events = (await read(portFor(restored))).paths.events.filter(event => event.type === 'switch');
  expect(events).toHaveLength(2);
  expect(events[0]).not.toHaveProperty('origin');
  expect(events[1].origin).toEqual({ actId: history.at(2).id, by: 'agent' });
});
