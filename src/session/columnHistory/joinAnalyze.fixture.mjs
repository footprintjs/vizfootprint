/**
 * The dashboard join's `analyze()`, end to end: a history issued and drained
 * before growth, the join staged and published, then the joined door's
 * analysis act. Returns what the act answered and the records the joined
 * history holds, with clocks taken out — the bytes `joinAnalyze.test.mjs`
 * holds equal to the build before the name rule (`joinAnalyze.before.test.json`).
 */
import { openJoinHistory, reopenJoinHistory } from './join.js';
import { apply, extension, identity, offer, source } from './joinCase.fixture.mjs';
import { host, native } from './joinHost.fixture.mjs';

const checkpoint = (app) => app.snapshot().checkpoint;

/** A joined door, opened over a host that drained the original history and published the join. */
export async function joinedDoor() {
  let app = host();
  const first = openJoinHistory(source(), identity, app.options);
  await first.select('category', 'A');
  await first.seek('s1');
  await apply(app, first, await offer(first));
  const empty = await offer(first);
  await first.bookmark('after issue');
  await app.save(first);
  app = app.cold();
  const second = await reopenJoinHistory(source(), identity, app.options, checkpoint(app));
  app.apply(empty, await second.page(empty));
  await second.accept(empty);
  app = app.cold();
  const third = await reopenJoinHistory(source(), identity, app.options, checkpoint(app));
  await third.accept(empty);
  await apply(app, third, await offer(third));
  await third.publish(await third.stage(extension()), app.commit);
  app = app.cold();
  const target = app.target();
  const door = await reopenJoinHistory(extension().definition, target.identity, app.options, checkpoint(app));
  return { app, door };
}

const clockless = (value) => JSON.parse(JSON.stringify(value, (key, v) => (key === 'ts' || key === 'timestamp' || key === 'elapsedMs' ? undefined : v)));

/** The joined door's `analyze()`: its answer, then the records its history holds after it. */
export async function joinAnalyze() {
  const { app, door } = await joinedDoor();
  const answer = await door.analyze();
  await app.save(door);
  const records = JSON.parse(native(await door.checkpoint()).log);
  return clockless({ answer, records });
}
