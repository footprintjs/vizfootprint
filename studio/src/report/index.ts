/** A separately loadable reader. No authoring, scrolling stage or StoryDeck dependency. */
export { InlineFinding } from './InlineFinding.js';
export { FindingReport } from './FindingReport.js';
export type { FindingReportProps, ReportParagraph } from './FindingReport.js';
export { ReportReader, type ReportReaderProps } from './ReportReader.js';
export type {
  ChartCitation, InlineChart, InlineFindingProps, InlineStoryOptions, ParagraphLayout,
} from './inlineEvidence.js';
export { reportFromNotes, type ReportNoteOptions } from './reportFromNotes.js';
export { renderStaticReport } from './staticReport.js';
export { ReportTemplatePicker } from './ReportTemplatePicker.js';
export type { ReportTemplate, ReportTemplatePickerProps } from './ReportTemplatePicker.js';
export { renderOfflineStory, type OfflineFigure, type OfflineFinding, type OfflineStoryOptions } from './offlineStory.js';
export { SlideViewport } from './SlideViewport.js';
