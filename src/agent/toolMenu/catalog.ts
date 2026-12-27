import { BUILTIN_ANALYSES, type BuiltinAnalysisName } from '../../def/builtin/names.js';
import { chartKindsDescriptor } from '../chartKinds/catalog.js';
import type { VizTool } from '../port.js';
import { createToolNameMap, type VizToolNameStyle } from '../toolNames.js';
import { selectionHistoryDescriptor } from '../selectionChanges.js';
import { WHATS_HERE_DESCRIPTION, dispatchDescription, DISPATCH_LEVELS_SENTENCE, WHY_DESCRIPTION, FORK_DESCRIPTION, BOOKMARK_DESCRIPTION, PATHS_DESCRIPTION, COMPARE_DESCRIPTION, PROPOSE_CHART_DESCRIPTION } from './descriptions.js';
import { WHY_SCHEMA, FORK_SCHEMA, BOOKMARK_SCHEMA, PATHS_SCHEMA, COMPARE_SCHEMA, PROPOSE_CHART_SCHEMA, WHATS_HERE_SCHEMA } from './schemas.js';
import { declareAnalysisTool } from './declareAnalysis.js';
import { dispatchSchema } from './dispatchSchema.js';
import { gestureDescriptors, type VizGestureTool } from '../gestures/menu.js';
import { withMeaningsDescriptions } from '../declaredActs/descriptions.js';
import { withAttentionDescription } from '../attention/description.js';
import { NOTE_TOOL } from '../note/menu.js';

const baseDescriptors = (directedWalks: boolean, levels: boolean, calculations: readonly BuiltinAnalysisName[]): readonly VizTool[] => [
  { name: 'whats_here', description: WHATS_HERE_DESCRIPTION, inputSchema: WHATS_HERE_SCHEMA },
  { name: 'dispatch', description: dispatchDescription(directedWalks) + (levels ? DISPATCH_LEVELS_SENTENCE : ''), inputSchema: dispatchSchema(directedWalks) },
  declareAnalysisTool(calculations),
  { name: 'why', description: WHY_DESCRIPTION, inputSchema: WHY_SCHEMA },
  { name: 'fork', description: FORK_DESCRIPTION, inputSchema: FORK_SCHEMA },
  { name: 'bookmark', description: BOOKMARK_DESCRIPTION, inputSchema: BOOKMARK_SCHEMA },
  { name: 'paths', description: PATHS_DESCRIPTION, inputSchema: PATHS_SCHEMA },
  { name: 'compare', description: COMPARE_DESCRIPTION, inputSchema: COMPARE_SCHEMA },
  { name: 'propose_chart', description: PROPOSE_CHART_DESCRIPTION, inputSchema: PROPOSE_CHART_SCHEMA },
];

export interface VizDescriptorOptions {
  namespace?: string;
  names?: VizToolNameStyle;
  /** Advertise the scalar history tool when the corresponding live port registers a grant. */
  selectionHistory?: boolean;
  /** Include the read-only catalog of built-in charts. */
  chartKinds?: boolean;
  /** Include the gesture tools named, listed after every other tool in the menu's own order. */
  gestures?: readonly VizGestureTool[];
  /** Describe the part `meanings` and the `declared` a port given `meanings` serves. */
  meanings?: boolean;
  /** Describe the `attention` a port given an `attention` reader carries on `whats_here`. */
  attention?: boolean;
  /** Include `note`, which writes a finding into the dashboard's notes, after every other tool but the gesture tools. */
  notes?: boolean;
  /** Offer the walks "upstream" and "downstream", as a port does over a dashboard whose relations declare `end`. */
  directedWalks?: boolean;
  /** **Experimental.** Say how to open a box and how to go up, as a port does over a dashboard with a table that declares `levels`. */
  levels?: boolean;
  /** The calculations that the page brings along, by name: a port offers an agent these to declare, and no others. Left out, all of them. */
  calculations?: readonly BuiltinAnalysisName[];
}

function descriptorSet(options: Pick<VizDescriptorOptions, 'selectionHistory' | 'chartKinds' | 'gestures' | 'meanings' | 'attention' | 'notes' | 'directedWalks' | 'levels' | 'calculations'>): readonly VizTool[] {
  const base = baseDescriptors(options.directedWalks === true, options.levels === true, options.calculations ?? BUILTIN_ANALYSES);
  const tools = options.selectionHistory ? [...base, selectionHistoryDescriptor('selection_changes')] : base;
  const withKinds = options.chartKinds ? [...tools, chartKindsDescriptor] : tools;
  // the meanings add words to the base tools' descriptions only; the gesture tools come after, untouched
  const meant = options.meanings ? withMeaningsDescriptions(withKinds) : withKinds;
  // the pointer adds its words to `whats_here` only, after the meanings' sentence when both are asked for
  const attended = options.attention ? withAttentionDescription(meant) : meant;
  // the note tool writes; it comes after the tools that read and act, untouched by their sentences
  const menu = options.notes ? [...attended, NOTE_TOOL] : attended;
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
