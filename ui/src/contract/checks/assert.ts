/** A step's typed failure — carries the plain-words reason into the report. */
export class StepFailed extends Error {}

/** Assert one step condition; the failure detail lands in the report verbatim. */
export function check(cond: boolean, okDetail: string, failDetail: string): string {
  if (!cond) throw new StepFailed(failDetail);
  return okDetail;
}

/** A plain-words descriptor fragment (single shared branch point). */
export function flag(cond: boolean, yes: string, no: string): string {
  return cond ? yes : no;
}
