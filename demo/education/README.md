# UAE education explorer

Explore school totals, national graduate counts and the Ministry’s institution directory. The agent reads the current comparison, answers follow-ups, points to relevant marks, and proposes a new breakdown when the chart cannot answer the question.

## Start a local dashboard

Use Node 22.16 or 24 and a built checkout with the repository dependencies installed. For the offline version, run `npm run demo` and open [Education](http://127.0.0.1:5180/education). Only this computer can open it, unless you name another address in `VIZ_DEMO_HOST`. To share a self-contained file, run `node demo/education/build.mjs education.html`. Its small local guide uses fixed rules and sends nothing to a model.

For live chat, install the separate locked provider dependencies. Set `EDUCATION_ENV_FILE` to an absolute path outside the checkout containing the server’s `ANTHROPIC_API_KEY`. An existing server environment variable also works. The server expects direct Claude Haiku 4.5 and binds only to loopback.

```sh
cd demo/education/live
npm ci
npm test
node server.mjs
```

Open [the local dashboard](http://127.0.0.1:5254/education). Chat sends the question, recent dialogue, current chart evidence and any requested directory results to Anthropic through AgentFootprint. It costs money to run. No key goes to the browser. The live route has no scripted answer fallback. It keeps conversation checkpoints in server memory for up to 30 minutes, with a limit of 32 checkpoints. It is a local demo without multi-user authentication.

## Try an investigation

1. Open **Map** and ask “Where are most of the institutions located?” Choose another emirate on the map and ask “How does this compare with the leader?” The temporary pointer should leave the current selection intact.
2. Open **Open full map**. Search by English or Arabic name and expand a listing to read its address and any branch note. The three listings without a published emirate have their own bar and no map shape.
3. Choose **Higher education**, then **ICT** and 2022. Ask “Which year had the most graduates?” Change the measure to **Female graduates** and ask “What about women that same year?” The answer should follow the year under discussion, while the chart keeps 2022 selected.
4. Ask “How did men and women compare across these five years?” Review the proposed chart before approving it. Ask “What was the gap in the final year?” Save the answer. Ask to remove the comparison. Either decline to keep it or approve the change.
5. Open **Story**. Try slides, the full-page reader and print. Focus a linked phrase to light its evidence. **Open live view** restores that finding’s dashboard. Findings stay in the current tab until reload. A host can preload reviewed snapshots through the build option `findings`. Keep response tokens, provider requests and temporary screen handles out of saved findings.

With the map beside the bars, the guide points directly to the measured emirate and highlights the matching bar. It checks the name, count and selection in the same screen read. **Unlisted** and compact layouts use the bar alone. Opening the full directory suspends guide access and retires outstanding pointers. The chat endpoint still receives just the eight comparison bars as chart measurements.

## How a follow-up reaches the model

Open **Map** on a wide screen, ask “Which emirate has the most listings?”, select **Unlisted** and ask “How many listings are in my selection now?” Open the details below both answers. The browser’s first packet includes both charts. The second replaces only the bar chart because the unknown group has no map shape.

The [browser](conversation.mjs) reads the visible marks every time. The [server](live/screen.mjs) applies `applyDashboardUpdate`, checks the expected chart set, titles, counts, cursor and outlines against the public data and keeps only the verified display fields. Each model request includes that compact description alongside its own question, including during tool calls. A delta needs its base in the dialogue. The server rechecks visible bars on every question. When the exact full question survives and all its rows still match, the model can get one compact table alongside that question. The latest `chart_context.barsFromRevision` names the table. Only the current turn supplies the selection and authorized pointer targets. A changed value or missing base sends fresh rows in full. The live request still includes this evidence and conversation history, so a smaller update alone cannot establish token savings.

Only a delivered answer acknowledges a base for the same conversation and grant. A request to point becomes an indicated subject only when the browser reports that all requested marks appeared on the current picture. A partial or missed pointer retains the dialogue without confirming a mark. The next packet is full after four packets, a change of source or layout, or an interrupted turn. If the server lost just the description, the client retries once with a fresh read. Expired or unauthorized chats require **New chat**. A multi-user host must supply its authenticated viewer and permission revision to `grant` and verify data access on every request.

The live test suite uses Chromium and a local provider fixture. It checks both outgoing requests around a pointer call and separately verifies a new chart, a collapsed phone layout, compaction and rejected stale inputs.

## Evidence and boundaries

- [School Explorer](https://www.mohesr.gov.ae/EN/OpenData/Pages/home.aspx) supplies six school-sector totals without an academic year. Students per teacher does not measure class size.
- [UAE.Stat](https://uaestat.fcsc.gov.ae/vis?df%5Bag%5D=FCSA&df%5Bds%5D=FCSC-RDS&df%5Bid%5D=DF_HE_GRADUATES&df%5Bvs%5D=2.3.0&lc=en) supplies new higher education graduates, broken down by gender and ten fields for 2020–2024. The dataset is national.
- The [Ministry geospatial dashboard](https://www.mohesr.gov.ae/EN/OpenData/Pages/Geospatial-Dashboard.aspx) lists 96 institutions in October 2026. Its filters give 93 an emirate. There were 89 visible address popups and 10 branch notes. Keep an absent field unknown. A branch note does not add an institution. The [Natural Earth](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/) shapes show emirate totals. They do not locate campuses or distribute national graduates.
- [Directory queries](query/README.md) use the VizFootprint DuckDB-WASM adapter. The live server compares every field with the snapshot before a map answer. It returns individual details only on request. From the project root, `node demo/education/query/export.mjs .` compares all rows with the memory engine and writes CSV and JSON.

The reusable features are available through `vizfootprint/ui/pointer`, `vizfootprint/dashboard-charts` and `vizfootprint/ui/story/page`. The host owns its data, authorization, permitted chart recipes, saved evidence and layout. See the [integration guide](../../skills/vizfootprint/references/integration.md).

## Linked previews

The [emirate bindings](geo/emphasis.mjs) join the bar and its map shape by
the directory's full region name. The bar can say “RAK” and the region can
say “Ras Al Khaimah”. Both use the [same scoped link set](../../ui/src/compose/links/README.md).
Hover, focus and a confirmed pointer briefly outline the matching marks.
Selecting a region advances the dashboard cursor once. Reopening a saved
view restores the selection. The live dashboard and its detached story
have separate bindings. Missing required views stop a question before it
can read marks or send a request.

### Selecting several emirates

Select Sharjah, then Shift-click Dubai or press Shift+Enter on its region.
Both the bars and the map outline the two groups. **Open full map** lists
62 institutions out of 96. The [selection adapter](geo/selection.mjs)
keeps full names for the directory and saved story. Shift-click **Unlisted**
to include the three records with no known emirate. Their bar is marked
and the map still outlines just the two emirates. A plain
click chooses one group again. **Clear focus** restores all listings.

### Exploring the full map

**Open full map** starts [GeoMap](geo/FullMap.jsx) with the dashboard’s
current selection. **Zoom to selection**, drag to pan, then use **Fit map**
to see every emirate. **Back** and **Forward** replay the map session,
including the directory filter. Moving the camera leaves the list unchanged.
Closing the dialog keeps the selected groups and ends this map history.
The guide can point to the inline chart again when the dialog closes.

The module initializes when the dialog opens. The single-file export
includes its code so the map also works offline.
