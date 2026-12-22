export { categoricalMatrix } from './categoricalMatrix.js';
export { measurementDetails } from './measurement.js';
export type { ChartMeasurement } from './measurement.js';
export { VizScatter } from './VizScatter.js';
export type { VizScatterProps, ScatterDatum, RegressionGeom } from './VizScatter.js';
export { VizBar } from './VizBar.js';
export type { VizBarProps, BarDatum } from './VizBar.js';
export { VizLine, lineCompat } from './VizLine.js';
// a point on a run of dates or on a band of categories — the two arms of `LinePoint` (band versus run is the x column's)
export type { VizLineProps, LinePoint, DatedLinePoint, BandLinePoint, NumericLinePoint } from './VizLine.js';
export { VizMap } from './VizMap.js';
export type { VizMapProps, RegionDatum, GeoFeature, GeoFeatureCollection, GeoGeometry, GeoRing } from './VizMap.js';
export { VizTable } from './VizTable.js';
export type { VizTableProps, TableRow, SortDirection, TableSortState } from './VizTable.js';
export { VizHistogram } from './VizHistogram.js';
export type { VizHistogramProps, HistogramBinDatum } from './VizHistogram.js';
export { VizHeatmap } from './VizHeatmap.js';
export type { VizHeatmapProps, HeatmapCellDatum } from './VizHeatmap.js';
export { VizBoxPlot } from './VizBoxPlot.js';
export type { VizBoxPlotProps, BoxPlotDatum } from './VizBoxPlot.js';
// THE FRAME (R6): several layers of marks over one margin box, one pair of
// scales and one guide. Exported with its geometry doors, because a host that
// composes its own stack aligns to the same boxes the frame does.
export { VizFrame, FRAME_PADS, CAPTION_ROOM, isFrameChartKind, framePad, framePlotBox, frameLayerBox } from './VizFrame.js';
export type { VizFrameProps, VizFrameLayer, FrameChartKind, FrameAxis, FrameLayerDraw, FramePad, FramePlotBox } from './VizFrame.js';
// where a chart shows its one warning collection: a list above the plot, or a badge overlaid in its corner
export type { WarningPlacement } from './frameWarnings/WarningNotes.js';
export { VizNetwork, autoLayout, type NetworkAutoLayout, networkMaps, type NetworkMaps, type NetworkMapsState, type NetworkMapDrawing } from './VizNetwork.js';
export { boxNode, type BoxNodeOptions } from './networkBox/boxNode.js';
export type { VizNetworkProps, NetworkNode, NetworkEdge, NetworkWalk, NetworkEdgePress, NetworkNodeSlot, NetworkNodeShape, NetworkNodeMark, NetworkNodeSetting, NetworkNodeChannels, NetworkNodeColumn, NetworkEdgeMark, NetworkMarkState } from './VizNetwork.js';
// a network's edges by kind, as a part the chart is handed
export { edgeKinds } from './edgeKinds/edgeKinds.js';
export type { EdgeLine, EdgeKindLook, EdgeKindsOptions, EdgeKindsRead, KindsUnderLine, NetworkEdgeKind, NetworkEdgeKinds } from './edgeKinds/types.js';
export { EncodingPicker } from './EncodingPicker.js';
export type { EncodingPickerProps } from './EncodingPicker.js';
// THE ONE binding law — "which field does this channel encode": the session's
// binding when it named one, the chart's own field prop otherwise. Exported so
// a host resolves it the same way the charts and the contract renderers do,
// instead of writing a fourth copy of `encoding[channel] ?? fallback`.
export { boundField } from './binding.js';
// THE ONE hover rule — "is this mark hovered": a mark's row ids against the host's
// `RenderState.hover`. Exported so a React caller hands a chart the same port the
// contract renderers build (`hover={hoverPort(keys, onHover)}`).
export { hoverPort } from './hover/index.js';
export type { HoverPort, HoverRows } from './hover/index.js';
// …and the dashboard's hover names its TABLE (a row id names a row only within its table): each view reads the ids on
// its own table (`hoverOn`, `hoverPortOn`), and only a relation the session holds carries rows to another (`TableHover.related`).
export { hoverOn, hoverPortOn, partlyOn, renderHoverOn, rowsOn } from './hover/index.js';
export type { HoverState, TableHover } from './hover/index.js';
// …and beside it, what a host puts on `RenderState.fieldLabels` (protocol 2.3): the label and unit declared for each
// field a view (or one layer) draws, so a view drawn through the contract prints the words a chart mounted directly does
export { renderFieldLabelsOn } from './fieldLabels.js';
// …and the rest of that one rule, for a layer adapter drawing its own marks (law 5 of the layer port):
// how many of a mark's rows are hovered, the attribute its look reads (all or some), and its words
export { markHover, hoverAttrs, hoverWords } from './hover/index.js';
export type { MarkHover } from './hover/index.js';
// …and the chart's side of the locate port (`../contract/locate.ts`), for a layer adapter or a custom chart drawn in
// SVG: describe the scales and marks as drawn, and the question is answered and carried to the page the same way
export { locateInPlot } from './locate/index.js';
export type { BandChannel, ChannelGeometry, MarkAnswer, NumberChannel, PlotGeometry, SvgBox } from './locate/index.js';
// THE GROUP LIMIT — how many groups a grouped bar or an overlaid histogram draws (one palette hue each); more are refused in words.
export { groupColor, MAX_GROUPS } from './groups/groups.js';
// ChartFrame / AxisLabel / scales / defaultCompat moved to the public
// primitives tier (../primitives) — re-exported from the package root there.
export type { DateOrderReading, DateOrderNote } from '../dateOrder/index.js';
export type { NearbyInput, NearbyOptions, NearbyPick, NearbyPickById, PickMode, PickRegion } from './nearby/index.js';
