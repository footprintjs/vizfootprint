/**
 * THE CALCULATION ENGINE, loaded when the first calculation runs (./README.md). The calculations, the folds over a
 * table and `why` take footprintjs and foottrace from here and from nowhere else, so a page of charts that
 * calculates nothing does not download them.
 */
export type Engine = typeof import('./parts.js');

let loaded: Engine | undefined;
let loading: Promise<Engine> | undefined;

/** Is it here? An act asks before it waits, so once the engine is here an act waits for nothing and lands in the order it always did. */
export function engineHere(): boolean {
  return loaded !== undefined;
}

/** Load it, once for the page. A load that failed is not kept here, so the next act asks again; whether the browser fetches it again is the browser's to say. */
export function loadEngine(): Promise<Engine> {
  loading ??= import('./parts.js').then(
    (parts) => (loaded = parts),
    (thrown: unknown) => {
      loading = undefined;
      throw new Error(`vizfootprint: nothing was calculated, because the calculation engine could not be loaded (${String(thrown)}). If asking again does not help, load the page again: a browser can remember a failed download`, { cause: thrown });
    },
  );
  return loading;
}

/** Hand over the engine a file imported itself (`../making/readyMade.ts`). Nothing is loaded after that. */
export function provideEngine(parts: Engine): void {
  loaded = parts;
  loading = Promise.resolve(parts);
}

/** The engine, for code that runs once it is here. */
export function engine(): Engine {
  if (loaded === undefined) {
    throw new Error('vizfootprint: the calculation engine is not here yet. It loads when the first calculation runs. To build a chart before that, make the calculation with a function of "vizfootprint/calculations"');
  }
  return loaded;
}

/** footprintjs's `flowChart`, for a chart that is built when its calculation runs. */
export const flowChart: Engine['flowChart'] = (...args: Parameters<Engine['flowChart']>) => engine().flowChart(...args);
