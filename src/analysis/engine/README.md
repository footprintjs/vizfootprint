# engine — footprintjs and foottrace, loaded with the first calculation

A calculation runs as a footprintjs flowchart, and what it [leaves for `why`](../trace/README.md) is read with foottrace. A page that only draws, filters and links charts needs neither. So `buildDashboard` starts without them, and the first calculation of the page loads them, once.

They come in a file of their own. Vite, Rollup and webpack split it off by themselves; esbuild does it with `splitting: true`, and puts them in the one file without it. In Node no act waits: opening `vizfootprint/calculations` opens them too.

## What an app notices

- **The first calculation takes as long as that download.** So does opening a saved session with a step that made a column or a table. Every later one waits for nothing. An analysis of your own with its own runner does not wait for it either.
- **The table is looked at after the wait**, its columns and its rows. So a refresh meanwhile counts as if it had come before the act: the values are the new ones, and a formula over a column that it took away is refused. A step taken meanwhile is not overrun: the act is refused with "the history moved while this act ran", as after any slow read. Ask again.
- **The act goes by its call.** An app may use the same options or cause for its next call during the wait. The act keeps the table, the cause and the actor it was handed.
- **Leave the rows that you hand in as `input` alone until the act has landed.** A calculation of the library (`{ builtin: … }`) waits with a copy of them, so a cell you change meanwhile does not count. A change inside a cell does, because the copy is one level deep. So does a change in a list or a row of a class of your own, or in a row with a computed or hidden cell: those are not copied. An analysis written in code gets your very list and rows, because it may know them as objects. Leave the object of such an analysis alone too, handed in as `def` or registered: its functions are taken when it runs.
- **If the download fails, the act throws**, nothing lands, and the next act asks again. With webpack that is enough. A page built with Vite, Rollup or esbuild has to be loaded again, because the browser remembers the failed file (seen in Chromium 149). `replay` opens a saved session all the same: every step is there, and a gap says of each missing column or table why it is not. `restoreOrderedHistory` opens a history whole or not at all, so it throws and says why.
- **A definition that is wrong by itself is still refused at once.** Judging one needs no engine. One that asks for something the table does not have, such as a column, is refused after the wait.

An app that has to calculate without a network takes the engine along from the start: it makes one calculation itself. Each function of `vizfootprint/calculations` that makes one (`defineAnalysis`, `buildBuiltinAnalysis`, `correlationAnalysis` and the others like it) brings the engine in the first download. The chart of what they make can be asked for before it ever ran, and a page that is built as one file needs no second one:

```ts
import { correlationAnalysis } from 'vizfootprint/calculations';

const priceByUnits = correlationAnalysis({ x: 'price', y: 'units' });
priceByUnits.def.build(); // its flowchart, before the first run
```

Named in the definition, `{ builtin: 'correlation', x: 'price', y: 'units' }`, and brought along with `{ analyses: [correlation] }`, the same calculation leaves the engine for later.

## For a file of the core

- Take `flowChart` from `./index.js`, and from `footprintjs` only a type. One value imported from there anywhere in the core puts the engine back in the first download. [`firstDownload.test.ts`](firstDownload.test.ts) asks a bundler, and names the file.
- Take `defineAnalysis` and a built-in calculation from their own files, never from `../../calculations/index.js`. That door takes them from [`../readyMade.ts`](../readyMade.ts), which hands the engine over as it loads. A bundler leaves that file out of a page that uses none of its functions, because `sideEffects` in `package.json` does not name it.
- No other door of the core than `vizfootprint/calculations` may reach a file that imports `footprintjs`, a type included. So an app that calculates nothing need not install it. [`doors.test.ts`](doors.test.ts) walks the doors of the core. Before a release, `scripts/release/consumer/plain.mjs` and `plain-react.mjs` open every door that needs no add-on in an app without the engine. Beside the calculations only `vizfootprint/studio/make` needs it, because it brings all twelve.
- Only the calculations themselves may ask for it: what makes one, and [`../../calculations/`](../../calculations/README.md), which makes one from its record ([`whoAsks.test.ts`](whoAsks.test.ts)). An act knows of no engine: it asks the calculation itself what it still has to `load`. Nothing comes back once that is here, so a later act waits for nothing, and acts land in the order they always did. An analysis that was handed over as a module has no `load`, because it brought all it needs.
