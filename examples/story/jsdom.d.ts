/**
 * The few jsdom doors this example's test uses, typed here so `npm run
 * typecheck:examples` reads the test without adding a type package to the
 * repository (its other tests reach jsdom only through vitest's environment).
 * Test-only; shapes as jsdom's own documentation gives them.
 */
declare module 'jsdom' {
  export type DOMWindow = Window & typeof globalThis;
  export class VirtualConsole {
    on(event: 'jsdomError', listener: (error: Error) => void): this;
    on(event: string, listener: (...args: unknown[]) => void): this;
  }
  export interface ConstructorOptions {
    runScripts?: 'dangerously' | 'outside-only';
    pretendToBeVisual?: boolean;
    url?: string;
    virtualConsole?: VirtualConsole;
    beforeParse?(window: DOMWindow): void;
  }
  export class JSDOM {
    constructor(html?: string, options?: ConstructorOptions);
    readonly window: DOMWindow;
  }
}
