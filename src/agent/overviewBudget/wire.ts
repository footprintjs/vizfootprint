export type Reply = Record<string, unknown>;

const encoder = new TextEncoder();
export const utf8 = (text: string) => encoder.encode(text).byteLength;

export const overviewRefusal = () => ({ ok: false, reason: 'OVERVIEW_REPLY_UNAVAILABLE' });
export const MIN_OVERVIEW_BYTES = utf8(JSON.stringify(overviewRefusal()));

/** Size and return the same JSON, detached from producer-owned objects. */
export function fitReply(reply: Reply | undefined, maxBytes: number): Reply | undefined {
  if (reply === undefined) return undefined;
  const text = JSON.stringify(reply);
  return utf8(text) <= maxBytes ? JSON.parse(text) as Reply : undefined;
}

/** The same refusal with its cause in words when that fits the budget, and the bare refusal when it does not. */
export function withDetail(bare: Reply, detail: string, maxBytes: number): Reply {
  return fitReply({ ...bare, detail }, maxBytes) ?? bare;
}
