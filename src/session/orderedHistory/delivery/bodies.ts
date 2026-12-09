/** The page bodies every reader door serves, and the one page budget. */

/** The largest page, in UTF-8 bytes. A value past it cannot ride. */
export const byteLimit = 8192;
export const encoder = new TextEncoder();
export const unavailable = JSON.stringify({status:'unavailable'}, null, 1);
export const tooLarge = JSON.stringify({status:'unavailable', reason:'entry-too-large'}, null, 1);
export const unsupported = JSON.stringify({status:'unavailable', reason:'unsupported-value'}, null, 1);
export const readyBody = (id: string, acts: readonly object[], done: boolean, omittedOwn: number) =>
  JSON.stringify({status:'ready', delivery:id, boundary:done ? 'done' : 'open', acts, ...(omittedOwn ? {omittedOwn} : {})}, null, 1);
