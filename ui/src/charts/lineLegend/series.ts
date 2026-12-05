export type LineLegend = false | readonly string[];
export type SeriesColor = (name: string | undefined) => string;

/** Series names arrive in chart order. The host list only determines membership. */
export function listedNames(names: readonly (string | undefined)[], requested: readonly string[]): string[] {
  const wanted = new Set(requested);
  return names.filter((name): name is string => name !== undefined && wanted.has(name));
}

export function legendNames(names: readonly (string | undefined)[], option: LineLegend | undefined) {
  if (option === undefined) return names.length < 2 ? [] : names;
  return option === false ? [] : listedNames(names, option);
}

export function lineColor(name: string | undefined, colorOf?: SeriesColor, scaleHue?: string) {
  return colorOf ? colorOf(name) : scaleHue ?? 'var(--vzf-brand)';
}
