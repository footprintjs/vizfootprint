# The table's one tab stop, in a real browser

`focus.smoke.test.ts` mounts a host that owns a `VizTable`'s rows (`page.fixture.tsx`) in headless Chromium, and changes them with an ordinary state update, as data arriving does. It checks what jsdom cannot show, because jsdom moves no focus when a node is removed and fires no blur on a click on the page:

- the row holding focus leaves the data: focus moves to the row that took the stop, and that row is the only one at `tabindex="0"`;
- focus put down on the page (a click on a blank area) and then the row leaves: focus stays on the page;
- Tab enters the table on its first row, ArrowDown, Home and End move focus where they say, and one more Tab leaves the table.

A failure names what held focus: its tag, its accessible name and its `tabindex`. The viewport is tall enough that every point measured is on screen. It runs only where Chromium can start (`VZF_CHROME` names another browser).
