/** Spatial queries over one snapshot of projected marks. No renderer or session import. */
export { createPointIndex } from './pointIndex.js';
export type { NearestOptions, PointIndexFactory, PointQueries, PointIndex, PointIndexOptions, SearchBox } from './pointIndex.js';
export type { Point, Strategy as PointSearchStrategy } from './search/index.js';
export { createGeometryIndex } from './geometry/index.js';
export type { GeometryIndex, GeometryIndexOptions, MarkGeometry } from './geometry/index.js';
export { createTimeIndex, type TimeIndex } from './timeIndex.js';
export { createBoundsCandidates } from './search/boxes.js';
export { networkOf, type Network, type NetworkColumns } from '../network/network.js';
export { treeOf, type Box, type NodeTree } from '../network/tree.js';
export { mapAt, type ChosenMark, type Fate, type MapEdge, type MapNode, type NetworkMap } from '../network/map.js';
export { mapOfPick, type PickedMap } from '../network/pick.js';
export type { MapPick } from '../network/gestures.js';
export { networkPicture } from '../network/picture/picture.js';
export type {
  NetworkMark, NetworkPicture, NetworkShape, PictureCounts, PictureEdge, PictureNode, PlacedShape,
} from '../network/picture/types.js';
export { rectHolds, circleHolds, ringsHold } from './contains.js';
