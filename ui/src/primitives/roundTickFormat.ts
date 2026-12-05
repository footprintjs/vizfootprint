const SUFFIXES: readonly (readonly [number, string])[] = [
  [1e12, 'T'],
  [1e9, 'B'],
  [1e6, 'M'],
  [1e3, 'k'],
];

/** Select one unit and precision for the entire linear tick run. */
export function roundTickFormat(largest: number, power: number, digits: number) {
  const decimals = Math.max(0, -power);
  // ONE WAY OF WRITING FOR THE WHOLE AXIS, chosen so that neighbouring ticks never read alike:
  //  - a unit (k, M, B, T) from ten thousand up, when the step is no finer than a thousandth of it;
  //  - the value in full, to the step's decimals, for an axis whose largest tick is between a
  //    ten-thousandth and 1e15;
  //  - otherwise (very small or very large) exponent form, carrying as many digits as it takes to
  //    tell one tick from the next.
  const unit = largest >= 10_000 && largest < 1e15 ? SUFFIXES.find(([size]) => largest >= size)! : undefined;
  const unitDecimals = unit === undefined ? 0 : Math.max(0, Math.log10(unit[0]) - power);
  const write: (value: number) => string =
    unit !== undefined && unitDecimals <= 3
      ? (value) => `${(value / unit[0]).toFixed(unitDecimals)}${unit[1]}`
      : largest >= 1e-4 && largest < 1e15
        ? (value) => value.toFixed(decimals)
        : (value) => value.toExponential(Math.max(0, digits - 1));
  // Targets between ticks keep the tick unit, with enough digits to identify their actual value.
  const format = (value: number): string => {
    if (value === 0) return '0';
    const label = write(value);
    if (unit !== undefined && unitDecimals <= 3) {
      const scaled = value / unit[0];
      return Number(label.slice(0, -1)) === scaled ? label : String(scaled) + unit[1];
    }
    if (Number(label) === value) return label;
    return label.includes('e') ? value.toExponential() : String(value);
  };
  return { write, format };
}
