# One network, three drawings

The same invented bakery, drawn with React, with D3 and on a canvas. Press a node or a line, draw an area, or move with the arrow keys. Each drawing has its own session, so you can compare what they record.

Run `npm run demo` in a built checkout and open [Network](http://localhost:5180/network). Add `?keys=numbers` to use numbers as the keys, or `?names=hidden` to keep every name from the assistant.

| File | Its one job |
|---|---|
| [data.mjs](data.mjs) | the two tables |
| [host.mjs](host.mjs) | the session, the places and the words, for any drawing |
| [React.jsx](React.jsx), [d3.mjs](d3.mjs), [canvas.mjs](canvas.mjs) | one drawing each |
| [main.jsx](main.jsx) | the page |

[The test](network.browser.test.mjs) puts each drawing through the same mouse, touch and keyboard gestures in Chromium. After every gesture it compares the record, what the assistant reads and what a screen reader is given, character for character. Run `npx vitest run demo/network`.

To build your own, start with [Draw your own network](../../ui/src/binding/network/README.md).
