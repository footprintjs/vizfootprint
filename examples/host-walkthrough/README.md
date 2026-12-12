# From a chart request to a saved finding

Run one host in Chromium with two synthetic service desks. The conversation and viewer decisions are scripted. The browser clicks the real chart, and VizFootprint records the interaction in a session. No server or model key is needed.

## Run

Use Node 22 or 24 and npm. Set `CHROME` to the full path of your Chrome executable, or use Chromium installed by Playwright 1.61.1. Put the core, UI and Studio archives in one directory. The runner reads the version from the [root manifest](../../package.json) and uses only those matching filenames. From the source checkout run

```sh
node examples/host-walkthrough/run.mjs /path/to/archives
```

[The runner](run.mjs) installs the archives and pinned dependencies in a temporary directory, bundles [the host](host.jsx), checks the page and removes the temporary project. npm may download dependencies. The last line should read `Replayed North · row n · waits`.

## Follow the session

1. Declining leaves zero steps. Renewing access before approval invalidates a second proposal. Approving a fresh comparison adds the chart at step 1.
2. “Which desk had the longest wait?” reads both bars. Clicking North creates step 2. “Did I choose that desk?” checks the current selection against the retained answer. Each turn measures the mounted chart with `chart_context`. The picture revision advances on each step. The private scope stays stable for the same viewer, conversation, grant and data.
3. **Save finding** links the word “North” to step 2. The note is step 3. Approving removal creates step 4.
4. A new session opens the checkpoint with the chart absent. The citation refuses a read without a grant. With a new grant it resolves row `n`. Seeking back restores the chart at the selection, then the note.

The example keeps the two exchanges and checkpoint in memory. Only the proposal description can go to a model. Keep approval callbacks, credentials, write authority and the trusted checkpoint digest in your host. In a service, authenticate every operation, read only authorized rows at the current revision, and recheck access at the write. Reset the conversation when the viewer or permissions change.
