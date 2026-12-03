import type { OrderedHistory } from './journal.js';

export function historyReaderKey(history: Pick<OrderedHistory, 'session' | 'identity' | 'lineage'>, reader: string, revision: string, filterRevision?: string,
  format: 'viz.acts/1' | 'viz.acts/native-match-v1' | 'viz.acts/native-undo-v1' | 'viz.acts/native-link-v1' | 'viz.acts/value-omission-v1' = 'viz.acts/1'): string {
  const { stream, generation, dataRevision } = history.identity;
  return JSON.stringify([format, stream, generation, history.lineage, history.session.revision, dataRevision, reader, revision, filterRevision ?? null]);
}
