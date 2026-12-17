// ── the tokenizer ────────────────────────────────────────────────────────────
type TokenKind = 'number' | 'name' | 'column' | 'op' | '(' | ')' | ',' | 'end';

export interface Token {
  readonly kind: TokenKind;
  /** The token as it was written — what a refusal quotes back. */
  readonly text: string;
  /** Where it starts, counted from 1, the way a person counts the characters they typed. */
  readonly at: number;
  /** A number token's value; a name or column token's name. */
  readonly value?: number | string;
}

/** The one refusal channel. Caught at the door of {@link parseFormula} — it never escapes this module. */
export class Refusal extends Error {}

export function refuse(problem: string): never {
  throw new Refusal(problem);
}

const isDigit = (c: string): boolean => c >= '0' && c <= '9';

const isNameStart = (c: string): boolean => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_';

const isNameRest = (c: string): boolean => isNameStart(c) || isDigit(c);

const isSpace = (c: string): boolean => c === ' ' || c === '\t' || c === '\n' || c === '\r';

/**
 * The text as tokens. Every character is either part of a token this grammar
 * has a rule for, or the reason the formula is refused — there is no third
 * outcome, and no character is silently skipped.
 */
export function tokenize(text: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    if (isSpace(c)) {
      i += 1;
      continue;
    }
    const at = i + 1;
    if (isDigit(c) || (c === '.' && isDigit(text[i + 1] ?? ''))) {
      let j = i;
      while (j < text.length && isDigit(text[j]!)) j += 1;
      if (text[j] === '.') {
        j += 1;
        while (j < text.length && isDigit(text[j]!)) j += 1;
      }
      const raw = text.slice(i, j);
      // A second point is a second number stuck to the first — never a decimal.
      if (text[j] === '.') refuse(`"${raw}." at position ${String(at)} is not a number — a number has one decimal point`);
      out.push({ kind: 'number', text: raw, at, value: Number(raw) });
      i = j;
      continue;
    }
    if (isNameStart(c)) {
      let j = i;
      while (j < text.length && isNameRest(text[j]!)) j += 1;
      const raw = text.slice(i, j);
      out.push({ kind: 'name', text: raw, at, value: raw });
      i = j;
      continue;
    }
    if (c === '"') {
      const close = text.indexOf('"', i + 1);
      if (close === -1) refuse(`the column name opened with " at position ${String(at)} is never closed`);
      const raw = text.slice(i + 1, close);
      if (raw.length === 0) refuse(`the empty name at position ${String(at)} is not a column`);
      out.push({ kind: 'column', text: raw, at, value: raw });
      i = close + 1;
      continue;
    }
    if (c === '+' || c === '-' || c === '*' || c === '/') {
      out.push({ kind: 'op', text: c, at });
      i += 1;
      continue;
    }
    if (c === '(' || c === ')' || c === ',') {
      out.push({ kind: c, text: c, at });
      i += 1;
      continue;
    }
    refuse(`the formula has no rule for "${c}" at position ${String(at)}`);
  }
  out.push({ kind: 'end', text: '', at: text.length + 1 });
  return out;
}
