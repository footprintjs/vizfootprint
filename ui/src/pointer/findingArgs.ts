import { screenFindingTool } from './screenMenu.js';

// Use the menu's own vocabulary. Callers receive independent copies of the schema.
const { properties } = screenFindingTool().inputSchema;
const histogramSubjects = screenFindingTool({ histograms: true }).inputSchema.properties.subject.enum;
type Field = keyof typeof properties;
type Args = Partial<Record<Field, string>>;

function refuse(key: Field | 'unknown' | 'arguments') {
  return { ok: false, reason: 'bad_arguments', key } as const;
}

function known(key: string): key is Field {
  return Object.hasOwn(properties, key);
}

/** Copy only enumerable data fields. A no-action choice ignores extra known strings. */
export function parseFindingSubject(input: unknown, histograms: boolean) {
  const args: Args = Object.create(null);
  try {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return refuse('arguments');
    for (const key of Object.keys(input)) {
      if (!known(key)) return refuse('unknown');
      const value: unknown = Object.getOwnPropertyDescriptor(input, key)?.value;
      if (typeof value !== 'string' || !value) return refuse(key);
      args[key] = value;
    }
  } catch {
    return refuse('arguments');
  }
  const { subject, chart, mark } = args;
  const subjects = histograms === true ? histogramSubjects : properties.subject.enum;
  if (!subject || !subjects.includes(subject)) return refuse('subject');
  if (subject === 'text_only' || subject === 'clarify') return { ok: true, args: { subject } as Args } as const;
  const rank = subject === 'leaders' || subject === 'largest_value' || subject === 'most_frequent';
  if (rank !== !!chart) return refuse('chart');
  if ((subject === 'mark') !== !!mark) return refuse('mark');
  return { ok: true, args } as const;
}

/** The page resolves a missing subject before it considers a comparison. */
export function checkComparison({ chart, against, peerLabel }: Args) {
  if (against && (chart || !properties.against.enum.includes(against))) return refuse('against');
  if (peerLabel && (chart || against)) return refuse('peerLabel');
  return { ok: true } as const;
}

/** Check screen_finding arguments only. The page owns the grant, snapshot and target checks. */
export function checkFindingArgs(input: unknown, { histograms = false }: { readonly histograms?: boolean } = {}) {
  const parsed = parseFindingSubject(input, histograms);
  return parsed.ok ? checkComparison(parsed.args) : parsed;
}
