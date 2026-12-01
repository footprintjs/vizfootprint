# Read exact path events in pages

A trusted in-process host can opt into path-event paging through `vizAsTools`. The host registers one port per authenticated reader and supplies the current immutable overview grant.

```ts
const port = vizAsTools(session, {
  overviewMaxBytes: 16000,
  pathEventPaging: true,
  readPosition: currentOverviewGrant,
});
```

The grant must bind the same session, reader and revision and explicitly allow `overviewPartSizes` and `pathEvents`. The latter grants every raw event in the cut and its total. The host permanently retires a withdrawn grant object and disposes the registration when it closes.

Call `viz.whats_here` with `{ of: ['paths'] }` to open a cut. Its `pathEventsPage` reference gives the cut ID, total row count, start of the inline tail and first continuation. Call `viz.paths` with `{ action: 'events', after, max }` until `next` is null. Verify that each page names the same cut and starts at the expected index. Append the inline tail after all prefix rows. Replace each raw event as a whole when applying the reconstructed list. Lifecycle events keep the fields from the native journal.

A cut holds up to 1,024 native events. Each overview tries up to 20 inline rows. Each page tries up to 20 rows and fits complete rows within an 8,192-byte UTF-8 reply. The registration retains four cuts. Retries use the same positions while the current permission and journal remain valid. A path-event overview is a standalone partial with no complete overview position. This operation leaves the ordered-history reader's deliveries and acceptance position alone.

A host that sends these bytes to another recipient rechecks the captured grant and recipient immediately before enqueue. The in-process port qualifies the tool result. The MCP server requires a separate host delivery bridge before it can serve this option.
