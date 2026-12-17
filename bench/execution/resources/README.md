# Browser heap samples and cancellation

After building core and UI, run `node bench/execution/resources/run.mjs` with the Playwright Chromium headless shell installed. The runner uses the [same shuffled bucket envelope workload](../README.md) with 100,000 rows and the built public package. Playwright serves the files locally by intercepting browser requests. No network service is needed.

## Page heap

One run per mode samples Chromium’s page `performance.memory.usedJSHeapSize` with precise memory reporting enabled. The page retains the synthetic rows and reference picture throughout. Chromium performs a requested garbage collection before each baseline. Samples cover the baseline, dispatch when applicable, initial return, resolution and first nearest query. A 1 ms interval adds samples while the page can run callbacks. Verification follows the final sample.

`sampledMax` is the largest observed value in bytes. `increase` subtracts the baseline for that mode. Short-lived allocations, especially inside synchronous work, can disappear between samples. The page counter excludes separate worker heaps and does not measure total process memory. Sample counts differ, so these observations cannot establish a true peak or a memory saving.

`typedInputBytes` records the disposable coordinate buffer before dispatch and must match the declared byte budget. Only the worker path transfers that buffer. The direct synchronous call has no such input buffer. This size excludes options, source rows, results and other allocations. Keep it separate from the page heap counter.

## Worker cancellation

The second check uses the browser executor and the shipped module worker. A test-only wrapper on the first worker observes reads of the transferred array’s length. On the 50,000th read inside preparation it signals the page and waits on a shared integer. The benchmark supplies isolation headers for this checkpoint. The production worker needs no shared memory.

An independent job on the same input starts while the first is paused. Releasing the checkpoint must return both plots. Aborting the original or submitting a newer job under the same key must request termination of the paused worker, reject the obsolete promise with `AbortError` and deliver no result from that worker. The independent job and any replacement must still match the reference, including ties, buckets, gaps and range queries. The runner fails if the checkpoint is never reached. This check is separate from memory sampling and measures no cancellation latency.

## Observations on 17 December 2026

[Raw results](results/2026-12-17.jsonl) from Chromium 149.0.7827.55 and Node 24.21.0. All four modes retained 797 displayed points across three runs with two gaps. Values below are bytes.

| Mode | Samples | Baseline | Largest page heap sample | Typed input |
| --- | ---: | ---: | ---: | ---: |
| sync | 4 | 12,824,864 | 20,540,096 | 0 |
| inline | 5 | 14,834,400 | 45,054,633 | 1,600,000 |
| sliced | 5 | 8,542,773 | 41,666,677 | 1,600,000 |
| worker | 20 | 8,590,713 | 21,658,573 | 1,600,000 |

The release control delivered one reply from the paused worker. Both cancellation cases produced zero replies from that worker and rejected the original promise with `AbortError`. All three independent jobs and the replacement passed the same picture and query checks.
