# `ui/src/scheduler` — the frame scheduler

One job: run long work in **slices**, so a big chart is drawn over several frames and the page gets its turn between them, instead of being held for the whole draw. The scheduler yields between slices and logs every overrun; a step that cannot be cut smaller than the budget still holds the page for that step (see [what it does not do](#what-it-does-not-do)). A chart hands the scheduler a job whose step works until a deadline and says how far it has come; the scheduler runs the steps across frames, the most urgent job first, and says how every job ended.

It is framework-free (no React, no DOM) and has one door, `index.ts`, which is also the package door `vizfootprint-ui/scheduler`. Nothing else in the package imports it statically (`door.test.ts` fails if something does), so a chart loads it with a dynamic `import()` the first time it has a big draw, and an app whose charts are small never bundles it.

```ts
const { createScheduler } = await import('vizfootprint-ui/scheduler');

const scheduler = createScheduler(); // animation frames in a browser, a timer elsewhere; an 8 ms budget
const owner = new AbortController(); // the chart's: abort it on unmount

let drawn = 0;
const job = scheduler.startJob(owner.signal, (deadline) => {
  while (drawn < points.length && performance.now() < deadline) drawPoint(points[drawn++]);
  return drawn / points.length; // 1 ends the job
}, { priority: 'draw', key: 'points' });

const end = await job.ended; // { outcome: 'done' | 'cancelled' | 'failed', words, overruns }
```

## The laws

The core owns only the job rules. Each is pinned in `scheduler.test.ts` (one case per row of its table), and the first four again over 300 seeded random job mixes in `property.test.ts`.

1. **Priorities, strict.** A slice steps jobs `hover` first, then `selection`, then `draw` (`PRIORITIES`), oldest first within one priority, so pointing stays instant during a big redraw. A higher job never waits behind a lower one in a slice: a hover job started by a draw's step runs in that same slice, before the draws still waiting. There is no ageing: a lower job runs only in the time the higher ones leave, so a stream of hover jobs, or one hover job that overruns every slice, starves a draw for as long as it lasts. That is never silent: a job passed over for `WAITING_LINE_SLICES` (60, about a second of frames) slices writes a `waiting` line, and one more every 60 slices after, counted from its last step.
2. **A time budget, not a count.** A slice's deadline is its start plus the budget (`BudgetRule`), or the frame source's own deadline if that is sooner. Each job is stepped at most once a slice, until the deadline; a step that returns early hands the rest of the slice on. The first step of a slice always runs, so work moves on however small the budget.
3. **Every job ends exactly once**, as `done` (its step returned 1), `cancelled` (its owner aborted, or a newer job took its `key`) or `failed` (its step threw, or returned anything but a number from 0 to 1, a promise included). The end is said three ways: `job.ended` (settles once, never rejects), `job.end()` and the log. There is no frame cap and nothing is ever dropped. An owner that aborts during its job's step ends the job at once; what the step then returns or throws is ignored. The end is settled (unqueued, `ended` resolved) before the owner's signal is touched, so a signal whose `removeEventListener` throws cannot undo it (a `port` line says so). At the end the scheduler lets go of the step, so a held `Job` handle keeps none of the step's data alive.
4. **A newer job replaces an older one with the same `key`** (the layer it draws), and the older one's end says `replaced by job n`. A newer job whose owner had already aborted replaces nothing: it ends `cancelled` (`its owner was cancelled before it started`) and is never queued.
5. **An overrun is said, never hidden.** A step that returns past its deadline writes an `overrun` line (how far past), and the job's end counts it; the job goes on.
6. **A failure stays in its job.** A throwing step fails its own job, with the thrown value on `JobEnd.thrown` for its owner (never in the log); the other jobs run.
7. **A port that breaks its laws is said, and never leaves the scheduler stuck.**
   - A frame source that cannot give a slice fails the jobs waiting on it, each in words: its request throws, it runs the slice inside its own request, or it reports the slice lost through `fail` (a `postTask` rejection the abort did not cause, an idle deadline whose `timeRemaining()` throws).
   - A clock (`now()`) that throws or reads no finite time is a `port` line, and the jobs fail in its words: at a job's start, that job, before it is ever queued; in a slice, every waiting job, and the slice is left cleanly, so a later job runs once the clock reads again. A clock that cannot be read never becomes an unlimited budget.
   - A stale run or failure report, a missing or throwing cancel, a source deadline that is not a time or lies before the slice began (NaN, -Infinity, the past), and a budget that answers badly or throws are each a `port` line, and the scheduler carries on: a bad deadline leaves the budget alone to set the slice's, a bad budget answer gives that slice `FRAME_BUDGET_MS`.
8. **Bad arguments are refused at the call**, in a sentence: an owner that is not an `AbortSignal`, a step that is not a function, an unknown priority, a key that is not a string, a frame source or budget without its methods.

## Its log

`scheduler.log()` hands back `{ entries, dropped }`: the newest `LOG_LIMIT` (200) lines, oldest first, each frozen with its time on the frame source's clock (the last good reading when the clock cannot be read) and its words (`start`, `progress`, `overrun`, `waiting`, `end`, `port`), and how many older lines were let go to keep it bounded. 200 lines hold the whole life of the last few dozen short jobs and the latest steps of a long draw; a long session of hovers cannot grow it.

It is a report for a reader, in a test or in dev tools, **never the record**: nothing is computed from it, the scheduler never reads it back, and nothing in it is recorded.

## The ports and their adapters

When a slice runs and how long it may take are two ports, each passed to `createScheduler({ frames, budget })` explicitly, never looked up in a registry (the rule `layeredRenderer({ layers, adapters })` follows). A host can bring its own adapter for either, such as a game loop's tick.

| Port | What it answers | Our adapters |
|---|---|---|
| `FrameSource` — `name`, `now()`, `request(run, fail?) → cancel` | when the next slice may run, and its deadline (`Infinity` when the source sets none and the budget decides) | `animationFrame()` (`requestAnimationFrame`, the default where the host has it); `postTask({ priority })` (`scheduler.postTask`, cancelled by its signal; where the host has only `scheduler.yield`, the continuation it resumes); `idle({ timeout })` (`requestIdleCallback`; the deadline is the idle time left; `IDLE_TIMEOUT_MS` = 100 ms so a never-idle page still gets slices); `timer({ delay })` (`setTimeout`, for Node and workers; the default elsewhere); `manual()` (a test turns it with `runSlice(deadline?)` and moves its clock with `advance(ms)`) |
| `BudgetRule` — `name`, `next()`, `observe(timing)` | how many milliseconds a slice gets | `fixed(ms)` (default `FRAME_BUDGET_MS` = 8 ms, half a 60 Hz frame, leaving the other half for input, style, layout and paint); `adaptive({ start, floor, ceiling, frame })` (halves after a slice past its budget or a frame that ran long, more than `LONG_FRAME_FACTOR` × a frame since the last slice; grows by `ADAPTIVE_GROW_MS` after one that fitted; between `ADAPTIVE_FLOOR_MS` = 2 and `ADAPTIVE_CEILING_MS` = 12 ms) |

Every adapter takes an optional clock (`now`, default `performance.now`, else `Date.now`). No adapter names `window`: each reads the one global it needs from `globalThis` after asking `typeof` (`frames/host.ts`), so the same code runs in a page, a worker and Node, and a test stubs the global. An adapter refuses, in a sentence at creation, a host that lacks what it needs and an option out of range. The `FrameSource` laws: `now` is finite and never goes back; a request is answered by exactly one run, later, never inside `request`; the deadline handed to `run` is no earlier than the clock when it runs, or `Infinity`; a cancelled request never runs, and cancelling twice or after the run does nothing. A source that can lose a slice it was asked for calls `fail(reason)` in place of `run`; ours do (`postTask`, `idle`), and with no `fail` to call they leave the failure loud (an unhandled rejection, a throw from the host callback).

Two things a frame source can do that the scheduler cannot see or undo:

- **A source whose `request` never calls back** (neither `run` nor `fail`) leaves its job pending for good, and after the job's own `start` line the log says nothing about it. No slice ever runs, and every later line (`progress`, `overrun`, `waiting`, a `port` line about a slice) is written from inside a slice or a report; the scheduler has no timer of its own to notice the silence. `requestAnimationFrame` in a page the browser is not showing is the everyday case: the job waits until the page is shown again. A caller that must not wait aborts the job's owner.
- **A source that calls `fail` and also keeps its request** leaves that request uncancelled. The scheduler takes `fail` as the request's end: it fails the waiting jobs and lets go of the request's cancel without calling it. If the source later runs that request after all, the run is ignored and a `port` line says so (a slice `that was cancelled or had already run`).

## The conformance check (`conformance/`)

`checkSchedulerAdapter(adapter, cases)` checks a host's `FrameSource` against those laws, the way `checkLayerAdapter` checks a layer adapter: one step per law, each `ok` with a sentence naming every case that broke it, and it never throws for its inputs (the adapter and the cases are read once, guarded; a throw from the adapter or a case's turn is a sentence).

A case says how the host gives the source a turn: `{ name, turn }`, for example `turn: () => frames.runSlice()` for `manual` or a game loop's tick. A case with no `turn` waits on the host's real timers (`TURN_MS` a turn), so run it with real timers.

| step | checked |
|---|---|
| `shape` | a name (a non-empty string), `now()` and `request(run)`; the cases are a non-empty list, each with a name and, if any, a function for its turn |
| `clock` | every reading of `now()` over the whole check is a finite number, never below the one before |
| `slice` | a request returns a cancel, and is answered within `WAIT_TURNS` (20) turns by exactly one run (watched `QUIET_TURNS` more), never inside the request; its deadline is a time no earlier than the clock at the run, or `Infinity`; cancelling after the run, twice, throws nothing |
| `cancel` | a request cancelled at once never runs, watched for as long as an answer took plus `QUIET_TURNS` |
| `rearm` | a request made inside a run is answered by a later run, never inside the first |
| `scheduler` | a real scheduler on the source runs a job of three slices to `done`, and says nothing about the source in its log |

What it cannot see: a run that comes after the check finished (a source slower than its wait), whether a source's slices fall where the host says they do (a frame, an idle period), and a source's `fail` (it cannot make a host lose a slice). Our five adapters pass it (`conformance/conformance.test.ts`, the browser ones on stubbed globals), and a source broken in each of the ways above fails exactly the step for that law.

## What it does NOT do

- **It does not draw.** A job's step draws; the scheduler only decides when. The drawing side is already a port: SVG and canvas (and later WebGL) are layer adapters on `LayerAdapter`, so a chart picks its drawing strategy without the scheduler knowing.
- **It is not the record.** Nothing it does lands a commit, and its log is a report. Counts, words and selection come from all the data, never from the marks drawn so far: that is the chart's law, not the scheduler's.
- **It does not age priorities.** Priority is strict, by the owner's ruling: a `draw` waits for as long as `hover` or `selection` jobs take every slice, however long that is. It is said (`waiting`, every `WAITING_LINE_SLICES` slices), not prevented. A hover job must keep to its deadline for the draws behind it to move.
- **It does not share time fairly between jobs of one priority.** The older job takes the slices until it ends; the next waits, and says so the same way. A layer's newer draw replaces its older one instead of queueing behind it.
- **It does not cut a step short.** It can only choose when the next step starts. A step that runs past its deadline is not stopped: it is logged (`overrun`, law 5) and counted in the job's end, and the page is held for as long as that step takes. So a job is only as kind to the page as its smallest step. A job whose one step cannot fit the budget overruns on every slice, and each is logged.
- **It does not know what a chart is.** Its first user is `../charts/markLayers`: past 10,000 points `VizScatter` and `VizLine` draw in batches of marks, each chart one `draw` job whose step commits batches until the deadline and always commits one. Past about 80,000 points one batch takes longer than the 8 ms budget to commit, so most steps of such a draw overrun, every one logged; the chart's own README gives the measured times. The words a chart says while it draws, and when a draw stops short, are the chart's.

## Lessons taken

- **From Weave (WeaveJS, `IScheduler` / `PlotTask`):** one scheduler runs every long job across frames with a stop time per frame and a progress number, and a job dies with its owner. Kept, as `step(deadline) → progress` and the `AbortSignal` owner.
- **From the owner's ticker library (`@statetree/ticker`):** the queue on animation frames, three priorities and the split loop are kept. Not kept: a per-frame COUNT of work instead of a time budget (a count that suits fast items stalls on slow ones; here every slice has a deadline); a 100-frame cap that silently drops every queued job (here there is no cap, and every job ends in words); no cancellation (here an owner's signal or a newer job for the same layer cancels, and says so); and a last chunk not trimmed to the end (here the step itself works to the deadline and reports exact progress, and an overrun is said).

## Files

| file | owns |
|---|---|
| `scheduler.ts` | `createScheduler`: the queue, the slice, the job rules |
| `types.ts` | the ports, a job and its end, the log's lines |
| `budget.ts` | `fixed`, `adaptive` and their constants |
| `log.ts` | the bounded log (`LOG_LIMIT`) |
| `words.ts` | the sentences' small parts |
| `frames/` | the frame source adapters, and `host.ts`: what the host offers, asked by `typeof` |
| `conformance/` | `checkSchedulerAdapter`: reading its inputs, the turns it waits, and the laws |
| `index.ts` | the one door |
