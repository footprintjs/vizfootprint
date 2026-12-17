# Dedicated compute workers

```js
const { createBrowserExecution } = await import('vizfootprint/execution/browser');
const executor = createBrowserExecution({
  onRoute: (place, job) => console.log(job.kind, place),
});
```

Pass the executor to [prepareDensePlotAsync](../../../ui/src/dense/README.md#preparing-a-plot-asynchronously) or [preparePointIndex](../points/README.md). Call `executor.close()` when the view is done. The first worker job opens a module worker. A successful worker can serve the next job. Cancellation or transport failure retires that worker.

The bundler resolves `thread.js` next to this module. Enable ES worker chunks in Vite for its dynamic imports. The worker loads only the requested numeric operation. Dense and point jobs send coordinates and geometry. Row keys, callbacks and session access stay in the application.

## Startup and failures

If Worker is absent, automatic placement uses the local path. Otherwise the built-in automatic worker first receives `{ id, kind, prepare: true }` with no input. After loading its kernel it replies `{ id, ready: true }`. Each occupied slot checks each kernel once. The default startup timeout is 3,000 milliseconds and the overall job deadline still applies.

If opening or preparing a worker fails, the executor disables automatic offload for its lifetime and runs the job locally. The route observer reports both attempts. Expiry or cancellation ends the job. Once a data message has been attempted, any failure rejects the job. A transferred buffer may already be detached, so the executor never replays it.

Custom `openWorker` factories retain the original `{ id, kind, input }` protocol. Set `workerStartupTimeoutMs` explicitly if your custom worker also implements the readiness exchange. Forced workers and policy-selected workers use the original protocol and propagate startup failures. Use `adapters.worker` to replace the protocol entirely.

[Drawing](../../../ui/src/dense/offscreen/README.md) is a separate choice.
