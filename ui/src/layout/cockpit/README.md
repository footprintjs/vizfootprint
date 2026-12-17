# Cockpit layout

[Geometry](geometry.ts) orders and sizes cells from the recorded layout and current chart list. It runs without a DOM. Its test in `geometry.test.ts` replays a drag after adding and removing charts.

[Controls](useCockpitControls.ts) manage menu focus. [Playback](usePlayback.ts) handles keyboard and fullscreen effects. [The band](useChartBand.tsx) adds resizing and drag behavior. [VizCockpit](../VizCockpit.tsx) binds those hooks to the chart strip and controls. A layout edit reaches the session through the host's `onLayoutChange` callback.
