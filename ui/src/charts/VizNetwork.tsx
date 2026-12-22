// Implementation and design notes in VizNetwork/README.md.
export type {
  NetworkNode, NetworkEdge, NetworkWalk, NetworkWalkQuestion, NetworkEdgePress, NetworkNodeSlot, NetworkNodeShape, NetworkNodeMark, NetworkNodeSetting, NetworkNodeChannels, NetworkNodeColumn, NetworkEdgeMark, NetworkMarkState, VizNetworkProps,
} from './VizNetwork/types.js';
export { VizNetwork } from './VizNetwork/chart.js';
export { autoLayout, type NetworkAutoLayout } from './VizNetwork/autoLayout.js';
