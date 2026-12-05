import { chromium } from 'playwright-core';

// BrowserServer owns the actual child and its temporary profile. Its kill() waits for cleanup.
export async function openOwnedBrowser(deadline, executablePath) {
  let launching;
  let server;
  let stopping;
  let closed = false;
  const kill = () => {
    if (server) stopping ??= server.kill();
    return stopping;
  };
  // Teardown awaits the same promise and surfaces any cleanup failure.
  const onAbort = () => { kill()?.catch(() => {}); };
  deadline.signal.addEventListener('abort', onAbort, { once: true });

  async function close() {
    closed = true;
    try {
      // Even a launch that settles after expiry belongs to this run.
      if (launching && !server) await launching.catch(() => {});
      await kill();
    } finally {
      deadline.signal.removeEventListener('abort', onAbort);
      deadline.dispose();
    }
  }

  try {
    await deadline.run(() => {
      launching = chromium.launchServer({
        headless: true, host: '127.0.0.1', executablePath, timeout: deadline.remaining(),
      }).then(owned => { server = owned; });
      return launching;
    });
    const browser = await deadline.run(() => chromium.connect(server.wsEndpoint(), { timeout: deadline.remaining() }));
    return {
      close,
      async withPage(measure) {
        deadline.remaining();
        if (closed) throw new Error('The gesture benchmark is closed');
        const page = await deadline.run(() => browser.newPage());
        try {
          await deadline.run(() => page.setContent('<!doctype html><html><body></body></html>'));
          return await deadline.run(() => measure(page));
        } finally {
          if (!deadline.signal.aborted) await deadline.run(() => page.close());
        }
      },
    };
  } catch (error) {
    await close();
    throw error;
  }
}
