// @standalone — keep this entry independent of shared chart chunks.
/**
 * vizfootprint/ui/scheduler — the frame scheduler: long jobs run in slices,
 * highest priority first, each ending exactly once and saying how. Framework-
 * free, and its own entry point so a chart loads it with a dynamic `import()`
 * only when it has a big draw. See README.md.
 */
export { createScheduler, PRIORITIES, WAITING_LINE_SLICES } from './scheduler.js';
export type { Scheduler, SchedulerOptions, Job, JobStep, JobOptions, JobPriority, JobOutcome, JobEnd, FrameSource, BudgetRule, SliceTiming, SchedulerLog, SchedulerLogEntry } from './types.js';
export { LOG_LIMIT } from './log.js';
// When a slice runs: the frame source adapters
export { animationFrame } from './frames/animationFrame.js';
export { postTask } from './frames/postTask.js';
export type { PostTaskOptions, TaskPriority } from './frames/postTask.js';
export { idle, IDLE_TIMEOUT_MS } from './frames/idle.js';
export type { IdleOptions } from './frames/idle.js';
export { timer } from './frames/timer.js';
export type { TimerOptions } from './frames/timer.js';
export { manual } from './frames/manual.js';
export type { ManualFrames, ManualOptions } from './frames/manual.js';
export type { ClockOption } from './frames/host.js';
// How long a slice takes: the budget rules
export { fixed, adaptive, FRAME_BUDGET_MS, FRAME_MS, ADAPTIVE_FLOOR_MS, ADAPTIVE_CEILING_MS, ADAPTIVE_GROW_MS, LONG_FRAME_FACTOR } from './budget.js';
export type { AdaptiveOptions } from './budget.js';
// A host's own frame source, checked against the same laws
export { checkSchedulerAdapter, SCHEDULER_ADAPTER_STEPS } from './conformance/checkSchedulerAdapter.js';
export { TURN_MS, WAIT_TURNS, QUIET_TURNS } from './conformance/turns.js';
export type { SchedulerAdapterCase, SchedulerAdapterReport, SchedulerAdapterStep, SchedulerAdapterStepName } from './conformance/types.js';
