import type { NetworkEdge, NetworkNode } from '../VizNetwork.js';

export const placedNode = (node: NetworkNode) => Number.isFinite(node.x) && Number.isFinite(node.y);
export const placedEdge = (edge: NetworkEdge) =>
  Number.isFinite(edge.sx) && Number.isFinite(edge.sy) && Number.isFinite(edge.tx) && Number.isFinite(edge.ty);
