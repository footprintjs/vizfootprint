# Compare dashboard sheets

Use the optional `vizfootprint-studio/workspace` entry. Load it on demand.
Its packaged guide is `vizfootprint-studio/src/workspace/README.md`.

- Give each sheet its own session, dashboard context, history and action targets.
  Keep its stable ID when moving or renaming it. Change the workspace scope
  when the authorized user or data scope changes.
- In a split view, send only the active sheet to the assistant. Activate it
  synchronously on a switch. Retire old proposals even if a person returns
  to the same chart. Reset pending work on permission or history loss.
- Pin each saved figure to its sheet, source version, revision, commit
  and chart. Recheck access at read time. Leave gaps for unavailable figures.
  Keep measures, time periods and units visible. Never compare incompatible
  numbers or move the live dashboard to show a saved slide.
- For a continuous article, call `appendFinding` with the confirmed text
  and only its cited charts. Keep the returned draft with the host's
  frozen evidence. Render `WorkspaceArticle` with the authorized resolver.
  A unique phrase in the paragraph highlights its chart on hover or focus.
  A repeated phrase keeps its control in the caption.
- For a side-by-side preview, use `PinnedComparison` with two authorized
  citations. Accept proposed chart IDs only from the current workspace
  under a valid lease. The host supplies any verified relation. Show both
  periods and keep the companion read-only. On a viewer's save request,
  reauthorize the two snapshots together and append one finding.
- To keep a chart's original form, use `captureChart` with a versioned renderer key, stable mark and the authorized JSON data for the view. Save scales, filters and gaps. After checking access, use `restoreChart` with your local renderer map. Use the resulting figure for both readers. Keep old renderers available for their saved versions.
