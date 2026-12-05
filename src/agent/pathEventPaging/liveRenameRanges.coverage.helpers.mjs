import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { workloadDeadline } from '../../../test/workload/deadline.mjs';
import { fixture, overview, renameTo } from './public.coverage.helpers.mjs';

// Preserve the original small cuts, then grow the same journal in steps of at most 50,000.
const cuts = [1, 9, 10, 99, 100, 999, 1000, 10_000,
  ...Array.from({ length: 20 }, (_, index) => (index + 1) * 50_000)];
const timeout = 60_000;

export function liveRenameRanges({ shapes, budgets, decision, checkBaseline }) {
  describe('one session grown to 1,000,000 events on the original ports', { shuffle: false, concurrent: false }, () => {
    let live;
    let deadline;
    let events = 1;
    const requests = [];
    const prepared = [];

    beforeAll(async () => {
      deadline = workloadDeadline(timeout);
      live = await deadline.run(() => fixture(1));
    }, timeout);

    afterAll(() => deadline.dispose());

    // Each search uses the same seeded draw order as the original four- or twelve-shape test.
    shapes.forEach((shape, index) => {
      it(`captures the one-event replies for shape ${index + 1}`, async () => {
        const caps = await deadline.run(() => budgets(cap => deadline.run(() => overview(live.portFor(cap), shape))));
        expect(caps.length).toBeGreaterThan(0);
        for (const cap of caps) {
          deadline.remaining();
          const port = live.portFor(cap);
          const expected = decision(await deadline.run(() => overview(port, shape)), shape, 1);
          requests.push({ shape, port, expected });
        }
        prepared.push(shape);
      }, timeout);
    });

    it('establishes the budget baselines before the first rename', () => {
      deadline.remaining();
      expect(prepared).toStrictEqual(shapes);
      checkBaseline?.(requests.map(request => request.expected));
    });

    for (let i = 1; i < cuts.length; i++) {
      const from = cuts[i - 1];
      const to = cuts[i];
      it(`renames from ${from} to ${to} events`, async () => {
        deadline.remaining();
        expect(events).toBe(from);
        expect(to - from).toBeGreaterThan(0);
        expect(to - from).toBeLessThanOrEqual(50_000);
        renameTo(live.session, from, to, deadline.remaining);
        events = to;
        // The original budget comparisons include every small cut and the millionth event.
        if (to <= 10_000 || to === 1_000_000) {
          for (const { shape, port, expected } of requests) {
            const reply = await deadline.run(() => overview(port, shape));
            expect(decision(reply, shape, to), JSON.stringify({ shape, events: to })).toStrictEqual(expected);
          }
        }
        const current = await deadline.run(() => overview(live.portFor(16_000)));
        expect(current.pathEventsPage.eventsTotal).toBe(to);
      }, timeout);
    }

    it('reaches the millionth event within the original deadline', () => {
      expect(events).toBe(1_000_000);
      deadline.remaining();
    });
  });
}
