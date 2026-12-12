# Give an assistant the current dashboard

[Copy the assignment](references/handoff.md) · [Pick one topic](SKILL.md) · [Compare the two messages](references/comparison.md)

If you have the shareable ZIP, open **dashboard.html** directly in a browser. Click **Blue**, choose **Show me that bar**, then **Try old pointer**. Expand the inspector to read the payload. The page uses synthetic data and a scripted model. It works offline.

## Run a real tool twice

Use Node 22 or 24. Run these commands in a fresh copy of this folder with both [6.2.0 core and UI archives](https://github.com/footprintjs/vizfootprint/releases/tag/v6.2.0) beside this README. The shareable ZIP includes them. npm fetches the remaining dependencies. No model key is needed.

```sh
npm init -y
npm install --save-exact --ignore-scripts --strict-peer-deps ./vizfootprint-6.2.0.tgz ./vizfootprint-ui-6.2.0.tgz agentfootprint@20.23.0 footprintjs@14.6.0 foottrace@2.3.2 react@18.3.1 react-dom@18.3.1
node examples/agent.mjs
```

The [runnable program](examples/agent.mjs) uses a scripted model and a real Viz session. It registers one read, asks which views are available and follows up with “Then do that.” The second request must contain the earlier question and delivered answer. The program checks that both calls reached the session.

```js
<!-- continue -->
```

Expect `PASS — previous dialogue retained, two independent reads`. This proves tool wiring and conversation carry. A live model still needs to choose the right tool.

## Rebuild the browser example

Run the following in the same folder, then open `dashboard.html`. The [integration guide](references/integration.md) maps each field to a provider request.

```sh
npm install --save-dev --save-exact esbuild@0.28.1
node examples/build.mjs
```

## Connect the screen

1. Create one [browser adapter](examples/dashboard.mjs) per authorized conversation. Render its Board with two chart datasets. Recreate the adapter when access changes.
2. After render, call `prepare(false)`. Send the stable instructions and tool schemas separately from the changing packet. Route each model call through the [tool handler](references/tools.md). Read fresh measurements before quoting a value.
3. Once the receiver confirms it has retained the packet, call `acknowledge()` on that turn. Click **Blue**, then call `prepare(true)` only if the next request includes the full prior state. Otherwise ask for a fresh description.
4. Apply the [update](examples/turns.mjs) against its matching base. Resolve any pointer from the latest read. Dispose the adapter when leaving the conversation.

Load the UI stylesheet when mounting the browser example. For in-memory data, esbuild can leave the optional DuckDB import external with `--external:@duckdb/duckdb-wasm`. Install that peer for DuckDB dashboards.

The browser and session examples illustrate separate integration points. Your host connects them, enforces access and supplies any historical queries.
