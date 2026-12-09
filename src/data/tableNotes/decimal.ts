/**
 * ONE DECIMAL VALUE, AS TEXT — the exact value a plain decimal literal writes,
 * so two texts are "the same number" only when they are EXACTLY the same
 * decimal value.
 *
 * `Number(text)` cannot answer that: `"1234567890123456780"` and
 * `"1234567890123456781"` round to one double, and so do `"1e400"` and
 * `"2e400"` (both Infinity). This never uses floating point: the literal's
 * digits and exponent are normalised with string and integer arithmetic.
 *
 * A plain decimal literal is an optional sign, digits with at most one point
 * (at least one digit somewhere), and an optional exponent (`e` or `E`, an
 * optional sign, digits). Anything else — a space, a thousands separator,
 * `0x10`, `Infinity`, `NaN` — is not judged.
 */

const LITERAL = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/;

/**
 * The normal form of a plain decimal literal — `"-12345e-2"` for `"-123.450"`,
 * `"0"` for any zero — or undefined for text that is not one. Equal normal
 * forms are equal values; unequal ones are unequal values.
 */
export function decimalValue(text: string): string | undefined {
  const match = LITERAL.exec(text);
  if (match === null) return undefined;
  const int = match[2]!;
  const frac = match[3] ?? '';
  if (int.length + frac.length === 0) return undefined;
  const digits = (int + frac).replace(/^0+/, '');
  // every zero is one value, whatever its sign or exponent
  if (digits.length === 0) return '0';
  const significant = digits.replace(/0+$/, '');
  const exponent = BigInt(match[4] ?? '0') - BigInt(frac.length) + BigInt(digits.length - significant.length);
  return `${match[1] === '-' ? '-' : ''}${significant}e${exponent.toString()}`;
}
