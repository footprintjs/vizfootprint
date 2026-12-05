import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { chromium } from 'playwright-core';
import { openOwnedBrowser } from '../../bench/x4/ownedBrowser.mjs';
import { workloadDeadline } from './deadline.mjs';

vi.mock('playwright-core', () => ({ chromium: { launchServer: vi.fn(), connect: vi.fn() } }));
beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }));
afterEach(() => { vi.resetAllMocks(); vi.useRealTimers(); });

it.each([true, false])('stops admitting pages at the shared deadline (stalled page: %s)', async stalled => {
  const server = { wsEndpoint: () => 'test-endpoint', kill: vi.fn().mockResolvedValue(undefined) };
  const page = { setContent: vi.fn(), close: vi.fn() };
  const browser = { newPage: vi.fn().mockResolvedValue(page) };
  chromium.launchServer.mockResolvedValue(server);
  chromium.connect.mockResolvedValue(browser);
  const owner = await openOwnedBrowser(workloadDeadline(250));
  const measure = vi.fn(() => 1);
  try {
    await owner.withPage(measure);
    await vi.advanceTimersByTimeAsync(120);
    if (stalled) {
      let release;
      const started = Promise.withResolvers();
      const pending = owner.withPage(() => {
        started.resolve();
        return new Promise(resolve => { release = resolve; });
      });
      await started.promise;
      const refused = expect(pending).rejects.toThrow('250 ms deadline');
      await vi.advanceTimersByTimeAsync(130);
      await refused;
      release();
      for (let i = 0; i < 2; i++) await expect(owner.withPage(measure)).rejects.toThrow('250 ms deadline');
      expect(browser.newPage).toHaveBeenCalledTimes(2);
      expect(measure).toHaveBeenCalledTimes(1);
      expect(server.kill).toHaveBeenCalledOnce();
    } else {
      for (let i = 0; i < 3; i++) await owner.withPage(measure);
      expect(browser.newPage).toHaveBeenCalledTimes(4);
      expect(page.close).toHaveBeenCalledTimes(4);
      expect(server.kill).not.toHaveBeenCalled();
    }
  } finally { await owner.close(); }
  expect(server.kill).toHaveBeenCalledOnce();
});

it('waits for a late browser launch and releases its child before reporting expiry', async () => {
  const launch = Promise.withResolvers();
  const exiting = Promise.withResolvers();
  const kill = vi.fn(() => exiting.promise);
  chromium.launchServer.mockReturnValue(launch.promise);
  let ended = false;
  const opening = openOwnedBrowser(workloadDeadline(250)).finally(() => { ended = true; });
  const refused = expect(opening).rejects.toThrow('250 ms deadline');
  await vi.advanceTimersByTimeAsync(250);
  expect(ended).toBe(false);
  launch.resolve({kill});
  await vi.advanceTimersByTimeAsync(0);
  expect(kill).toHaveBeenCalledOnce();
  expect(ended).toBe(false);
  exiting.resolve();
  await refused;
  expect(chromium.connect).not.toHaveBeenCalled();
});
