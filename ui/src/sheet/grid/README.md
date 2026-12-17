# Sheet grid

[metrics.ts](metrics.ts) maps scroll positions to rows, including when the canvas reaches its height limit. [status.ts](status.ts) formats the recorded values, sort state and omissions. [find.ts](find.ts) computes the next search position and describes the result.

[useSheetViewport](useSheetViewport.ts) measures the grid. [useSheetWindow](useSheetWindow.ts) reads one projected window and cancels obsolete requests. Menu, focus, search and key handlers share that window. [Sheet](../Sheet.tsx) renders only whole visible rows. See metrics tests in `metrics.test.ts` for the last row and absent cells.
