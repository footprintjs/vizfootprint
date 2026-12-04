import type { CommitView, ResourceInfoView, SourceInfoView, TableView } from './types.js';

/**
 * Which of the versions a commit was true of the dashboard has since LEFT — the
 * one comparison both stamps make. A name the held map does not carry is not
 * "moved": it is a name nothing vouches for now, and silence is not a change.
 */
function versionsLeft(stamp: Readonly<Record<string, string>>, held: Readonly<Record<string, { readonly version: string }>>): readonly { readonly name: string; readonly from: string; readonly to: string }[] {
  return Object.entries(stamp).flatMap(([name, from]) => (held[name] !== undefined && held[name].version !== from ? [{ name, from, to: held[name].version }] : []));
}

/**
 * A commit true of a data version the table has since left is marked, so a number it shows is not mistaken for
 * reproducible — but only for a table the dashboard reads: a table the wire names `unread` made no number on it.
 */
export function movedSince(data: Readonly<Record<string, string>> | undefined, sources: Readonly<Record<string, SourceInfoView>> | undefined, tables: readonly TableView[] | undefined): Pick<CommitView, 'dataMoved' | 'moved'> {
  if (data === undefined || sources === undefined) return {};
  const unread = new Set((tables ?? []).filter((t) => t.unread === true).map((t) => t.name));
  const moved = versionsLeft(data, sources).filter(({ name }) => !unread.has(name)).map(({ name, from, to }) => ({ table: name, from, to }));
  return { dataMoved: moved.length > 0, ...(moved.length > 0 ? { moved } : {}) };
}

/**
 * …and the RESOURCE twin, on the same comparison and for the same reason: a
 * commit standing on a structure file that has since been re-fetched is not
 * reproducible, and saying so is the only honest thing a log can do about bytes
 * it never read as rows.
 */
export function resourcesMovedSince(resources: Readonly<Record<string, string>> | undefined, held: Readonly<Record<string, ResourceInfoView>> | undefined): Pick<CommitView, 'resourceMoved' | 'movedResources'> {
  if (resources === undefined || held === undefined) return {};
  const moved = versionsLeft(resources, held).map(({ name, from, to }) => ({ resource: name, from, to }));
  return { resourceMoved: moved.length > 0, ...(moved.length > 0 ? { movedResources: moved } : {}) };
}
