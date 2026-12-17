# Keyboard brush

[axis.ts](axis.ts) converts a chart's numeric bounds and optional stops to increasing data order. [range.ts](range.ts) interprets a key and shift modifier against a draft. It returns whether the caller should consume the key. Only a completed action calls the host's `land` or `clear` function.

[The React hook](../brushKeys.tsx) retains the draft, handles focus, draws the controls and prevents the browser default for consumed keys. The reversed-axis test in `range.test.ts` exercises the decisions without React or a browser.
