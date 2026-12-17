/** No stylesheet import for a page which never loads the workspace. */
export const paneStyle = `
.vzfw { container: vzfw / inline-size; display:grid; height:100%; min-width:0; min-height:0;
  grid-template: auto minmax(0,1fr) / minmax(0,1fr); color:var(--vzf-ink,#172033);
  background:var(--vzf-paper,#f5f7fa); }
.vzfw-bar,.vzfw-tabs { display:flex; gap:6px; align-items:center; min-width:0; }
.vzfw-bar { flex-wrap:wrap; padding:4px 8px; border-bottom:1px solid var(--vzf-line,#dbe2ec);
  background:var(--vzf-surface,white); }
.vzfw-tabs { flex:1 1 12rem; overflow:auto; }
.vzfw-tabs>button,.vzfw-switch { border:none; background:transparent; color:inherit;
  padding:0 14px; min-height:40px; font:inherit; font-size:14px; font-weight:600;
  white-space:nowrap; cursor:pointer; border-radius:7px; }
.vzfw-tabs>button:hover,.vzfw-switch:hover { background:var(--vzf-surface-2,#eef2f7); }
.vzfw-tabs>button[aria-selected=true],.vzfw-switch[aria-pressed=true] {
  color:var(--vzf-on-brand-tint, var(--vzf-ink,#172033)); background:var(--vzf-brand-tint,#ece8ff); }
.vzfw-switch { border:1px solid var(--vzf-line,#dbe2ec); }
.vzfw-tabs>button:focus-visible,.vzfw-switch:focus-visible,.vzfw-grip:focus-visible,.vzfw-pane:focus-visible {
  outline:2px solid var(--vzf-ink,#172033); outline-offset:-3px; }
@media (forced-colors: active) {
  .vzfw-tabs>button[aria-selected=true],.vzfw-switch[aria-pressed=true] {
    text-decoration:underline; text-underline-offset:3px; }
  .vzfw-tabs>button:focus-visible,.vzfw-switch:focus-visible,.vzfw-grip:focus-visible,.vzfw-pane:focus-visible {
    outline:2px solid Highlight; outline-offset:-3px; }
}
.vzfw-body { display:flex; min-height:0; }
.vzfw-side { width:min(32%,23rem); flex:none; overflow:auto; }
.vzfw-panes { flex:1; min-width:0; display:grid; grid-template-rows:minmax(0,1fr); }
.vzfw-pane { min-width:0; min-height:0; }
.vzfw-content { min-width:0; min-height:0; height:100%; overflow:auto; }
.vzfw-pane[hidden] { display:none; }
.vzfw-content>.vzf-cockpit-root { height:100%; }
.vzfw-split>.vzfw-pane:not([hidden]) { display:grid; grid-template: auto minmax(0,1fr) / minmax(0,1fr); }
.vzfw-label { padding:5px 12px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;
  font-size:13px; font-weight:600; border-top:3px solid transparent; }
.vzfw-pane[role=tabpanel]>.vzfw-label { border-color:var(--vzf-brand,#7c5cff); }
.vzfw-grip { grid-area:1 / 2; display:grid; place-items:center; cursor:col-resize;
  background:var(--vzf-surface-2,#eef2f7); touch-action:none; user-select:none; }
.vzfw-grip::before { content:""; width:4px; height:42px; border-radius:4px; background:var(--vzf-ink-faint,#8a97a8); }
.vzfw-grip:is(:hover,:focus-visible)::before { background:var(--vzf-brand,#7c5cff); }
@container vzfw (max-width:960px) {
  .vzfw-body { flex-direction:column; }
  .vzfw-side { width:auto; max-height:33%; }
  .vzfw-panes { min-height:0; }
}
@container vzfw (max-width:540px) {
  .vzfw-tabs { flex-basis:100%; }
}
`;
