import { compareSourceVersions } from 'vizfootprint/source';
import type { CommitView, ResourceInfoView, SourceInfoView, TableView } from './types.js';

type Stamp = Readonly<Record<string, string>>;
type Held = Readonly<Record<string, { readonly version: string }>>;

/** A missing live name cannot prove movement. An old stamp is labelled even without a live reading. */
function changes(stamp: Stamp, held: Held | undefined, unread?: ReadonlySet<string>) {
  const moved: { name: string; from: string; to: string }[] = [];
  const notJudged: string[] = [];
  for (const [name, from] of Object.entries(stamp)) {
    const to = held?.[name]?.version;
    const verdict = compareSourceVersions(from, to);
    if (verdict === 'not-judged') notJudged.push(name);
    else if (verdict === 'different' && to !== undefined && !unread?.has(name)) moved.push({ name, from, to });
  }
  // A definite move can coexist with a legacy stamp. Preserve the existing result for names absent from the live map.
  const anyMoved = moved.length > 0 ? true : notJudged.length > 0 || held === undefined ? undefined : false;
  return { moved, notJudged, anyMoved };
}

export function movedSince(data: Stamp | undefined, sources: Readonly<Record<string, SourceInfoView>> | undefined, tables: readonly TableView[] | undefined): Pick<CommitView, 'dataMoved' | 'moved' | 'dataNotJudged'> {
  if (data === undefined) return {};
  const unread = new Set((tables ?? []).filter(t => t.unread === true).map(t => t.name));
  const { moved, notJudged, anyMoved } = changes(data, sources, unread);
  return {
    ...(anyMoved !== undefined && { dataMoved: anyMoved }),
    ...(moved.length > 0 && { moved: moved.map(({ name: table, from, to }) => ({ table, from, to })) }),
    ...(notJudged.length > 0 && { dataNotJudged: notJudged }),
  };
}

export function resourcesMovedSince(resources: Stamp | undefined, held: Readonly<Record<string, ResourceInfoView>> | undefined): Pick<CommitView, 'resourceMoved' | 'movedResources' | 'resourcesNotJudged'> {
  if (resources === undefined) return {};
  const { moved, notJudged, anyMoved } = changes(resources, held);
  return {
    ...(anyMoved !== undefined && { resourceMoved: anyMoved }),
    ...(moved.length > 0 && { movedResources: moved.map(({ name: resource, from, to }) => ({ resource, from, to })) }),
    ...(notJudged.length > 0 && { resourcesNotJudged: notJudged }),
  };
}
