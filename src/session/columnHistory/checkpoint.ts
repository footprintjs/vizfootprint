import type { Dashboard } from '../../def/buildDashboard.js';
import { stableJson } from '../../source/stableJson.js';
import { digest, restoreOrderedHistory, restoreVerifiedColumnHistory, type OrderedHistory, type Checkpoint } from '../orderedHistory/journal.js';
import { commitCounter, restoreCommitCounter, type NativeNavigation } from '../orderedHistory/recording.js';
import type { InteractionSession } from '../contract.js';
import type { StreamIdentity } from '../orderedHistory/types.js';
import type { EarlierReaderRecords } from '../orderedHistory/readerRecords.js';
import { MAX_CHECKPOINT, MAX_HISTORY, requireProof, verifyInlineRows, type FixedProfile } from './profile.js';

import { validFloor } from './allocation.js';

interface Payload {
  readonly version: 1;
  readonly original: Checkpoint;
  readonly definition: string;
  readonly rows: string;
  readonly commitFloor: number;
}

const encoder = new TextEncoder();
const withinLimit = (body: string) => body.length <= MAX_CHECKPOINT && encoder.encode(body).byteLength <= MAX_CHECKPOINT;

export interface CheckpointProfile {
  identity(): Promise<string>;
  rowDigest(session: InteractionSession): Promise<string>;
}

export function inlineCheckpointProfile(profile: FixedProfile): CheckpointProfile {
  return { identity: profile.identity, rowDigest: session => verifyInlineRows(profile, session) };
}

export async function captureCheckpoint(profile: CheckpointProfile, history: OrderedHistory): Promise<Checkpoint> {
  requireProof(history.complete && history.length <= MAX_HISTORY && history.session.saved().length === 0);
  const commitFloor = (history.session as typeof history.session & NativeNavigation)[commitCounter];
  requireProof(validFloor(commitFloor));
  const payload: Payload = {
    version: 1, original: await history.checkpoint(),
    definition: await profile.identity(), rows: await profile.rowDigest(history.session),
    commitFloor,
  };
  const body = JSON.stringify(payload);
  requireProof(withinLimit(body));
  return Object.freeze({ body, sha256: await digest(body) });
}

async function admitted(checkpoint: Checkpoint, profile: CheckpointProfile) {
  const { body, sha256 } = checkpoint;
  requireProof(typeof body === 'string' && withinLimit(body) && /^[a-f0-9]{64}$/.test(sha256) &&
    await digest(body) === sha256);
  const data = JSON.parse(body) as Partial<Payload>;
  requireProof(data?.version === 1 && data.original && typeof data.original.body === 'string' &&
    withinLimit(data.original.body) && typeof data.original.sha256 === 'string' &&
    data.definition === await profile.identity() && validFloor(data.commitFloor));
  const original = JSON.parse(data.original.body);
  requireProof(Array.isArray(original?.entries) && original.entries.length <= MAX_HISTORY);
  return { original: data.original, rows: data.rows, floor: data.commitFloor };
}

export async function reopenNative(profile: CheckpointProfile, dashboard: Dashboard, identity: StreamIdentity, capsule: Checkpoint,
  earlierReaderRecords?: EarlierReaderRecords) {
  const saved = await admitted(capsule, profile);
  const history = await restoreOrderedHistory(() => dashboard.createSession(), identity, saved.original.body, saved.original.sha256,
    { earlierReaderRecords });
  requireProof(await profile.rowDigest(history.session) === saved.rows);
  (history.session as typeof history.session & NativeNavigation)[restoreCommitCounter](saved.floor);
  return history;
}

/** The native body inside a capsule, or undefined when the capsule cannot be read. Nothing here is trusted yet. */
export function nativeBody(capsule: Checkpoint | undefined): { readonly readerRecords?: unknown; readonly dashboardRevision?: unknown } | undefined {
  try {
    const body: unknown = JSON.parse(JSON.parse(capsule!.body).original.body);
    return body && typeof body === 'object' ? body : undefined;
  } catch {
    return undefined;
  }
}

function normalizedCheckpoint(body: string) {
  // The host's statement about earlier reader records names them in the next body. That alone is not another source.
  const { dashboardRevision: _revision, dataRevision: _data, readerRecords: _records, log, ...journal } = JSON.parse(body);
  // Native replay adds this provenance marker to the restored record. All other
  // commit fields, native IDs/parents, side acts and witnesses must survive.
  const commits = JSON.parse(log).map((entry: { cause: { replayed?: true } }) => {
    const { replayed: _, ...cause } = entry.cause;
    return { ...entry, cause };
  });
  return stableJson({ journal, commits });
}

/** A native restore adds replay provenance; that alone does not advance the selected source. */
export function sameRestoredSource(left: Checkpoint, right: Checkpoint) {
  if (left.sha256 === right.sha256 && left.body === right.body) return true;
  const {original: a, ...outerA} = JSON.parse(left.body) as Payload;
  const {original: b, ...outerB} = JSON.parse(right.body) as Payload;
  const {dashboardRevision, dataRevision} = JSON.parse(a.body);
  const other = JSON.parse(b.body);
  return stableJson(outerA) === stableJson(outerB) &&
    dashboardRevision === other.dashboardRevision && dataRevision === other.dataRevision &&
    normalizedCheckpoint(a.body) === normalizedCheckpoint(b.body);
}

export async function stageNativeSuccessor(original: CheckpointProfile, target: CheckpointProfile, dashboard: Dashboard,
  identity: StreamIdentity, source: OrderedHistory, capsule: Checkpoint) {
  const saved = await admitted(capsule, original);
  const successor = await restoreVerifiedColumnHistory(() => dashboard.createSession(), source.identity,
    identity, dashboard.revision, saved.original);
  (successor.session as typeof successor.session & NativeNavigation)[restoreCommitCounter](saved.floor);
  const checkpoint = await captureCheckpoint(target, successor);
  const targetNative = JSON.parse(checkpoint.body).original as Checkpoint;
  requireProof(normalizedCheckpoint(targetNative.body) === normalizedCheckpoint(saved.original.body));
  requireProof(successor.length === source.length);
  for (let i = 0; i < source.length; i++) {
    requireProof(source.at(i) !== undefined && stableJson(source.at(i)) === stableJson(successor.at(i)));
  }
  return { checkpoint, successor };
}
