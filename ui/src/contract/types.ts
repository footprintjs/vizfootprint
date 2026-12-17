// Implementation and design notes in protocol/README.md.
export type { ChartEmission } from 'vizfootprint/selection';
export type { ResolvedChannel } from 'vizfootprint/def';
export type { TitledColumn } from 'vizfootprint/def';

export { RENDERER_PROTOCOL_VERSION, protocolMajor, speaksSameMajor } from './protocol/version.js';
export { type EmissionKind, isEmissionKind, type RendererCapabilities } from './protocol/capabilities.js';
export type {
  NavigateViewState,
  RendererArrangement,
  RendererCallbacks,
  RenderResource,
  HostHandshake,
  RendererHello,
} from './protocol/handshake.js';
export type { RenderRow, SelectionClauseView, RenderSelection } from './protocol/selection.js';
export type { RenderEncodings, RenderLayer, RenderState } from './protocol/state.js';
export type { MountedRenderer, Renderer, ContractGapKind, ContractGap } from './protocol/renderer.js';
