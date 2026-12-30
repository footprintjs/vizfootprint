/**
 * WHO SIGNS THE WORDS OF A CALL. The words that an agent sends are its own, whoever asked for them: the stricter rules for an
 * agent's words (a basis, and never a cause) are read by the signature, so another one would lift them. That a person took the
 * words over is written by the session, when a person does it.
 */
import type { Actor } from '../../cause/index.js';

const AS_A_PERSON: readonly unknown[] = ['human', 'humanEdited'];
const TAKEN_OVER = ['acceptedFrom', 'acceptedBy'] as const;

const signedBy = (author: Readonly<Record<string, unknown>>): string | undefined => {
  if (AS_A_PERSON.includes(author['kind'])) return `author.kind ${JSON.stringify(author['kind'])}`;
  const taken = TAKEN_OVER.find((key) => author[key] !== undefined);
  return taken === undefined ? undefined : `author.${taken}`;
};

/** What is wrong with the signature of a `describe` record that a port of `source` was sent; `undefined` when nothing is. The shape is the session's to judge. */
export function signatureIssue(source: Actor, record: Readonly<Record<string, unknown>> | null | undefined): string | undefined {
  const author = record?.['author'];
  if (source === 'user' || typeof author !== 'object' || author === null) return undefined;
  const signed = signedBy(author as Readonly<Record<string, unknown>>);
  return signed === undefined ? undefined
    : `describe.record is signed as a person's words (${signed}), and you are not one: sign what you write as author: { kind: "agent" }, with a basis. To put words before a person, send proposal: true; the session notes who accepts them`;
}
