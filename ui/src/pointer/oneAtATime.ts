/**
 * ONE AT A TIME, IN THE ORDER ASKED. Each run starts once the run asked before
 * it has settled, whether it answered or threw, so one failure never stops the
 * line. A pointer shows one act at a time: this is what keeps a second act from
 * taking it over while the first is still being shown.
 */
export type Turns = <T>(run: () => Promise<T>) => Promise<T>;

export function oneAtATime(): Turns {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(run: () => Promise<T>): Promise<T> => {
    const mine = last.then(run);
    last = mine.then(
      () => undefined,
      () => undefined,
    );
    return mine;
  };
}
