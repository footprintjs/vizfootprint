# Dedicated compute workers

```js
const { createBrowserExecution } = await import('vizfootprint/execution/browser');
const executor = createBrowserExecution({
  workerThreshold: 50_000,
  onRoute: (place, job) => console.log(job.kind, place),
});
```

Pass the executor to [prepareDensePlotAsync](../../../ui/src/dense/README.md#preparing-a-plot-asynchronously) or [preparePointIndex](../points/README.md). Call `executor.close()` when the view is done. The first worker job opens a module worker. A successful worker can serve the next job. Cancellation or transport failure retires that worker.

The browser adapter takes an optional `openWorker` factory for the same dedicated protocol. Otherwise the bundler resolves `thread.js` next to this module. Enable ES worker chunks in Vite for its dynamic imports. The worker imports only the requested numeric operation. Dense and point jobs send coordinates and geometry, leaving row keys, callbacks and session access in the application. Use `adapters.worker` to replace the protocol.

If Worker is absent, auto uses the local path. A blocked script after dispatch rejects the job. Choose inline explicitly on sites that disallow workers. [Drawing](../../../ui/src/dense/offscreen/README.md) is a separate choice.
