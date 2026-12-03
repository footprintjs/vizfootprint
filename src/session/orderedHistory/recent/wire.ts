import { RECENT_ACTS } from '../../formatNames.js';
import { recentByteLimit, type RecentWork } from './limits.js';

export type Scalar = string | number | boolean | null;
export type Field = readonly [string, Scalar];
type Token = { readonly text: string; readonly bytes: number };

// Every body opens with the schema's name and, in a field of its own, the version of its shape.
const head = `{"schema":"${RECENT_ACTS.schema}","version":${RECENT_ACTS.version},`;
const start = `${head}"status":"ready","scope":"authorized-cut","acts":[`;
export const unavailableRecent = `${head}"status":"unavailable"}`;

function end(remaining: number | undefined): string {
  return remaining === undefined ? '],"remaining":{"kind":"unknown"}}'
    : `],"remaining":{"kind":"exact","count":${remaining}}}`;
}

function escapedSize(value: string, room: number, work: RecentWork): number | undefined {
  let size = 2;
  if (value.length > room - size) return;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    work.escapeUnits++;
    if (code === 34 || code === 92 || code === 8 || code === 9 || code === 10 || code === 12 || code === 13) size += 2;
    else if (code < 32) size += 6;
    else if (code < 128) size++;
    else if (code < 2048) size += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      const low = value.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        size += 4;
        work.escapeUnits++;
        i++;
      } else size += 6;
    } else size += code >= 0xdc00 && code <= 0xdfff ? 6 : 3;
    if (size > room) return;
  }
  return size;
}

function scalarToken(value: Scalar, room: number, work: RecentWork): Token | undefined {
  if (typeof value === 'string') {
    const bytes = escapedSize(value, room, work);
    if (bytes === undefined) return;
    work.escapeUnits += value.length;
    return { text: JSON.stringify(value), bytes };
  }
  const text = JSON.stringify(value);
  return text.length <= room ? { text, bytes: text.length } : undefined;
}

/** The caller supplies only fixed punctuation and prepared primitive tokens. */
export class RecentFragment {
  #parts: string[] = [];
  #bytes = 0;

  constructor(private readonly room: number, private readonly work: RecentWork) {}

  get bytes(): number { return this.#bytes; }

  #append(text: string, bytes: number): boolean {
    if (bytes > this.room - this.#bytes) return false;
    this.#bytes += bytes;
    this.#parts.push(text);
    this.work.scratchBytes = Math.max(this.work.scratchBytes, this.#bytes);
    return true;
  }

  literal(text: string): boolean { return this.#append(text, text.length); }

  scalar(value: Scalar): boolean {
    const token = scalarToken(value, this.room - this.#bytes, this.work);
    return token !== undefined && this.#append(token.text, token.bytes);
  }

  finish(): string { return this.#parts.join(''); }
}

export function encodeMetadata(fields: readonly Field[], room: number, work: RecentWork): Token | undefined {
  const fragment = new RecentFragment(room, work);
  if (!fragment.literal('{')) return;
  for (const [name, value] of fields) {
    if (fragment.bytes > 1 && !fragment.literal(',')) return;
    if (!fragment.literal(`"${name}":`) || !fragment.scalar(value)) return;
  }
  return { text: fragment.finish(), bytes: fragment.bytes };
}

export function rowRoom(priorBytes: number, priorRows: number, remaining: number | undefined): number {
  return recentByteLimit - start.length - end(remaining).length - priorBytes - Number(priorRows > 0);
}

export function readyRecent(rows: readonly string[], rowBytes: number, remaining: number | undefined, work: RecentWork): string {
  const tail = end(remaining);
  work.wireBytes = start.length + rowBytes + tail.length;
  return start + rows.join(',') + tail;
}
