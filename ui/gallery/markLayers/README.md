# A chart that draws in slices, in a real browser

`keyboard.smoke.test.ts` mounts a line chart and a scatter (`page.fixture.tsx`) in headless Chromium, with a host that shows the hover its charts say. Past forty points the charts draw in slices of twenty on the page's own frame scheduler, so the test meets real frames.

It checks what jsdom cannot:

- the chart says it is drawing from its first frame to its last, in its name and in the picture, and is whole only then;
- the focus order (no point is a tab stop), that the arrow keys do nothing in these two charts, and that Enter selects the focused series;
- focus and hover together: the pointer on a dot of another series is said and lit while the focus stays, and the focused series is said again when the pointer leaves;
- a series focused while the chart draws stays the same focused node, and each of its slices arrives lit;
- nothing animates, with and without `prefers-reduced-motion`.

It runs only where Chromium can start (`VZF_CHROME` names another browser).
