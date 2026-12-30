/** One host-approved annual series. Missing is explicit, never inferred from a zero. */
export interface AnnualPoint {
  year: number;
  value: number | null;
  ids: string[];
}

export interface AnnualSeries {
  id: string;
  title: string;
  unit: string;
  source: { title: string; url: string };
  rows: AnnualPoint[];
  /** One earlier point for context only. Never enters the shared ranking. */
  prior?: AnnualPoint;
  /** Only the host can choose the denominator and conversion factor. */
  rate?: { base: string; scale: number; unit: string };
}

export interface StoryInput {
  /** A pointer to a scoped, immutable result. The host issues and authorizes this. */
  ref: string;
  scope: string;
  from: number;
  to: number;
  mode: 'totals' | 'rates';
  order: 'highest' | 'lowest';
  series: AnnualSeries[];
}

export interface StoryMark extends AnnualPoint {
  trend?: AnnualPoint[];
  inputs?: { numerator: number | null; denominator: number | null; scale: number };
  key: string;
  series: string;
  label: string;
}

export interface StoryPhrase { text: string; keys?: string[] }

export interface StorySection {
  id: string;
  title: string;
  paragraphs: StoryPhrase[][];
  chart: { kind: 'line' | 'bars' | 'paths'; title: string; unit: string; marks: StoryMark[] };
  note: string;
}

export interface DataStory {
  ref: string;
  title: string;
  dek: string;
  leader: string | null;
  sections: StorySection[];
  sources: { id: string; title: string; url: string }[];
}
