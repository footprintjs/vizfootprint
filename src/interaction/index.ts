/** Spatial queries over one snapshot of projected marks. No renderer or session import. */
export { createPointIndex } from './pointIndex.js';
export type { NearestOptions, PointIndexFactory, PointQueries, PointIndex, PointIndexOptions, SearchBox } from './pointIndex.js';
export type { Point, Strategy as PointSearchStrategy } from './search/index.js';
export { createGeometryIndex } from './geometry/index.js';
export type { GeometryIndex, GeometryIndexOptions, MarkGeometry } from './geometry/index.js';
export { createTimeIndex, type TimeIndex } from './timeIndex.js';
export { createBoundsCandidates } from './search/boxes.js';
export { networkOf, type Network, type NetworkColumns } from '../network/network.js';
export { networkPicture } from '../network/picture/picture.js';
export type {
  NetworkMark, NetworkPicture, NetworkShape, PictureCounts, PictureEdge, PictureNode, PlacedShape,
} from '../network/picture/types.js';
export { rectHolds, circleHolds, ringsHold } from './contains.js';
