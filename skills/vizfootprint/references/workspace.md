# Compare dashboard sheets

Use the optional `vizfootprint/studio/workspace` entry. Load it on demand.
After installation, read `node_modules/vizfootprint/studio/src/workspace/README.md`.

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
