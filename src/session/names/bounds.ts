/**
 * WHAT AN AGENT'S DECLARATION MAY HOLD — refused in words before any work.
 *
 * Every commit of a declared analysis carries its record, so a plain run of it,
 * by anyone, carries the whole record again. An agent's declaration is bounded
 * here, at the session, whichever door it came through (the agent tool,
 * `dispatch`, a host handing the session an agent-actor act). A person's and
 * the host's declarations are not bounded by this file.
 */
import type { BuiltinAnalysisDecl } from '../../def/builtinAnalyses.js';

/**
 * The most bytes an agent's declaration may take as JSON: 64 KiB, the same
 * ceiling the agent door already sets on what a comparison may carry
 * (`../../agent/compareResult/pointers.ts`) and close to its 64,000-character
 * ceiling on one compact analysis answer (`../../agent/compactAnalysis.ts`).
 */
export const AGENT_DECLARATION_MAX_BYTES = 65_536;

/** UTF-8 bytes of a well-formed string (`JSON.stringify` escapes a lone surrogate). */
function utf8Length(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit < 0x80) bytes += 1;
    else if (unit < 0x800) bytes += 2;
    else if (unit >= 0xd800 && unit <= 0xdbff) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

/** The sentence refusing an agent's record that is too large, or `undefined`. */
export function declarationSizeRefusal(id: string, record: BuiltinAnalysisDecl): string | undefined {
  const bytes = utf8Length(JSON.stringify(record));
  if (bytes <= AGENT_DECLARATION_MAX_BYTES) return undefined;
  return `analysis "${id}": an agent's declaration is at most ${String(AGENT_DECLARATION_MAX_BYTES)} bytes as JSON, and this one is ${String(bytes)} — every run of it carries it again; declare less`;
}

/** The sentence refusing a keyed column with more pairs than its table has rows, or `undefined`. */
export function pairsRefusal(id: string, record: BuiltinAnalysisDecl, rows: number): string | undefined {
  if (record.builtin !== 'keyedColumn' || record.values.length <= rows) return undefined;
  return `analysis "${id}": a keyed column has at most one value per row, and table "${record.table}" has ${String(rows)} row${rows === 1 ? '' : 's'} — this one brings ${String(record.values.length)} pairs`;
}
