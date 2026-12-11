import { annotationDescriptor } from './annotate.js';
import { chartKindsDescriptor } from '../chartKinds/catalog.js';
import type { VizTool } from '../port.js';
import { createToolNameMap, type VizToolNameStyle } from '../toolNames.js';
import { selectionHistoryDescriptor } from '../selectionChanges.js';
import { WHATS_HERE_DESCRIPTION, DISPATCH_DESCRIPTION, DECLARE_ANALYSIS_DESCRIPTION, WHY_DESCRIPTION, FORK_DESCRIPTION, BOOKMARK_DESCRIPTION, PATHS_DESCRIPTION, COMPARE_DESCRIPTION, PROPOSE_CHART_DESCRIPTION } from './descriptions.js';
import { DECLARE_ANALYSIS_SCHEMA, WHY_SCHEMA, FORK_SCHEMA, BOOKMARK_SCHEMA, PATHS_SCHEMA, COMPARE_SCHEMA, PROPOSE_CHART_SCHEMA, WHATS_HERE_SCHEMA } from './schemas.js';
import { DISPATCH_SCHEMA } from './dispatchSchema.js';
import { gestureDescriptors, type VizGestureTool } from '../gestures/menu.js';
import { withMeaningsDescriptions } from '../declaredActs/descriptions.js';
import { withAttentionDescription } from '../attention/description.js';
import { NOTE_TOOL } from '../note/menu.js';

const baseDescriptors: readonly VizTool[] = [
  { name: 'whats_here', description: WHATS_HERE_DESCRIPTION, inputSchema: WHATS_HERE_SCHEMA },
  { name: 'dispatch', description: DISPATCH_DESCRIPTION, inputSchema: DISPATCH_SCHEMA },
  { name: 'declare_analysis', description: DECLARE_ANALYSIS_DESCRIPTION, inputSchema: DECLARE_ANALYSIS_SCHEMA },
  { name: 'why', description: WHY_DESCRIPTION, inputSchema: WHY_SCHEMA },
  { name: 'fork', description: FORK_DESCRIPTION, inputSchema: FORK_SCHEMA },
  { name: 'bookmark', description: BOOKMARK_DESCRIPTION, inputSchema: BOOKMARK_SCHEMA },
  { name: 'paths', description: PATHS_DESCRIPTION, inputSchema: PATHS_SCHEMA },
  { name: 'compare', description: COMPARE_DESCRIPTION, inputSchema: COMPARE_SCHEMA },
  { name: 'propose_chart', description: PROPOSE_CHART_DESCRIPTION, inputSchema: PROPOSE_CHART_SCHEMA },
];
const historyDescriptors = [...baseDescriptors, selectionHistoryDescriptor('selection_changes')];

export interface VizDescriptorOptions {
  namespace?: string;
  names?: VizToolNameStyle;
  /** Advertise the scalar history tool when the corresponding live port registers a grant. */
  selectionHistory?: boolean;
  /** Include the read-only catalog of built-in charts. */
  chartKinds?: boolean;
  /** Let the agent record and remove visible chart findings. */
  annotations?: boolean;
  /** Include the gesture tools named, listed after every other tool in the menu's own order. */
  gestures?: readonly VizGestureTool[];
  /** Describe the part `meanings` and the `declared` a port given `meanings` serves. */
  meanings?: boolean;
  /** Describe the `attention` a port given an `attention` reader carries on `whats_here`. */
  attention?: boolean;
  /** Include `note`, which writes a finding into the dashboard's notes, after every other tool but the gesture tools. */
  notes?: boolean;
}

function descriptorSet(options: Pick<VizDescriptorOptions, 'selectionHistory' | 'chartKinds' | 'gestures' | 'meanings' | 'attention' | 'notes' | 'annotations'>): readonly VizTool[] {
  const tools = options.selectionHistory ? historyDescriptors : baseDescriptors;
  const withKinds = options.chartKinds ? [...tools, chartKindsDescriptor] : tools;
  // the meanings add words to the base tools' descriptions only; the gesture tools come after, untouched
  const meant = options.meanings ? withMeaningsDescriptions(withKinds) : withKinds;
  // the pointer adds its words to `whats_here` only, after the meanings' sentence when both are asked for
  const attended = options.attention ? withAttentionDescription(meant) : meant;
  const findings = options.annotations ? [...attended, annotationDescriptor] : attended;
  // the note tool writes; it comes after the tools that read and act, untouched by their sentences
  const menu = options.notes ? [...findings, NOTE_TOOL] : findings;
  const gestures = gestureDescriptors(options.gestures);
  // no gesture asked for: the very array, so a menu without them keeps its bytes
  return gestures.length === 0 ? menu : [...menu, ...gestures];
}

export function catalog(options: VizDescriptorOptions) {
  const namespace = options.namespace ?? 'viz';
  const descriptors = descriptorSet(options);
  const names = createToolNameMap(namespace, options.names ?? 'dotted', descriptors);
  const served = descriptors.map(tool => ({
    name: names.encode(namespace + '.' + tool.name),
    description: tool.description,
    inputSchema: structuredClone(tool.inputSchema),
  }));
  return { names, served };
}

/** Discover the descriptors without constructing a dashboard or granting any tool access. */
export function vizToolDescriptors(options: VizDescriptorOptions = {}): VizTool[] {
  return catalog(options).served;
}

/** Map only the tools in the selected menu. A foreign or unregistered wire name has no inverse. */
export function vizToolNames(options: Omit<VizDescriptorOptions, 'names'> & { style?: VizToolNameStyle } = {}) {
  return createToolNameMap(options.namespace ?? 'viz', options.style ?? 'dotted',
    descriptorSet(options));
}
