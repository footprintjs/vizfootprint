# `charts/refusal` — a chart that cannot draw says why

A chart that cannot draw its picture truthfully draws a sentence in its place instead (`ChartRefusal.tsx`). The same sentence goes to the warning collection above the chart when there is one (`LayerWarnings`), so a plain view or a frame lists it with its other warnings. Nothing is drawn half-right, and nothing is left blank.

```tsx
if (grouping?.refused !== undefined) return <ChartRefusal sentence={grouping.refused} />;
```

The sentence is the caller's: it says what was given and what to do so the chart draws. The grouped bar and the overlaid histogram refuse this way (`../groups`).
