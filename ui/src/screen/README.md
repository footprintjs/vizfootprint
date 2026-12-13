# Use a measured dashboard from a server

Import `vizfootprint-ui/screen` in the server process. It uses the same functions as the
browser and loads no React components, document, chart renderers or agent runtime.
The package still declares its normal peer dependencies. See the
[server example](../../../skills/vizfootprint/examples/server.mjs).

1. Choose the capabilities on the server. Use `vizScreenToolsMenu({ pages: true })`
   only when the browser permits paged reads. Use `measuredInstructions(options)` when
   attaching a fresh measurement result, or `vizScreenInstructions(options)` for tool
   reads. Match the options on the mounted assistant. Do not accept instructions
   or tool definitions supplied by a browser request.
2. Authenticate the viewer and validate the packet against the allowed chart schema.
   `CHART_DESCRIPTION_KEYS` lists possible top-level names, including optional ones.
   Validate types, sizes, nested values, dataset and field permissions separately.
   Never treat display labels as a source of executable filters.
3. Call `applyDashboardUpdate(prior, packet)` for exactly one conversation and grant.
   Start with an undefined base. Ask for a full read on an undefined result, a changed
   grant or missing history. Retain only after delivery. The result describes the
   dashboard. Read current measurements separately, even when no axes changed.
4. Send each requested action back to its authorized browser. A caption from
   `stepWords(act)` describes the request. Wait for the tool result before reporting
   success. `recordWords('select', viewId, field, value)` returns undefined when
   the short form cannot safely match the recorded wording.

[Browser side](../pointer/README.md) · [Committed descriptions](../chartContext/README.md)

## A comparison on a pausing page

Enable `pairedPoints: true` for the browser, server menu and instructions
together. The `point_at_mark` request takes a snapshot, a mark and an optional
`secondMark` on that same snapshot. A two-mark comparison can now finish
in one tool call. Check both display results. A failed second point does
not undo the first. [Browser setup and cancellation](../pointer/FOLLOW_UPS.md)
cover the single-call contract and how to clear a stale read.
