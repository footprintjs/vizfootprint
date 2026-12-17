/** The caller owns source rows. Only a job's numeric or plain-data input crosses a port. */
export interface Work<I, O> {
  /** The built-in worker has numeric 'dense' and 'points' kernels. Register other kinds on a custom adapter. */
  readonly kind: string;
  readonly size: number;
  /** Opt in for a linear pass, such as projecting a line already sorted by x. */
  readonly cost?: 'linear';
  readonly bytes: number;
  readonly input: I;
  readonly compute: (input: I) => O;
  /** A disposable copy only. Transferring a buffer can detach it. */
  readonly transfer?: readonly ArrayBuffer[];
  /** Optional bounded steps. A single compute call cannot be interrupted mid-call. */
  readonly steps?: (input: I) => Generator<void, O, void>;
}

export interface RunOptions {
  /** A newer request for this chart cancels its previous request, even on resize. */
  readonly key?: string;
  readonly signal?: AbortSignal;
}

export interface Executor {
  run<I, O>(job: Work<I, O>, options?: RunOptions): Promise<O>;
  close(): void;
}

export type Placement = 'inline' | 'sliced' | 'worker';

export interface ExecutionAdapter {
  supports?(kind: string): boolean;
  /** Recheck the deadline, cancellation and budget immediately before transferring after a pause. */
  run<I, O>(job: Work<I, O>, signal: AbortSignal, beforeSend?: (transfer?: readonly ArrayBuffer[]) => void): Promise<O>;
  close?(): void;
}

export interface Workload {
  readonly kind: string;
  readonly size: number;
  /** Opt in for a linear pass, such as projecting a line already sorted by x. */
  readonly cost?: 'linear';
  readonly bytes: number;
  readonly canSlice: boolean;
  readonly canOffload: boolean;
  readonly pending: number;
}
export type ExecutionPolicy = (work: Workload) => Placement;
