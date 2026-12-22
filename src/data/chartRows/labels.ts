import { cellString, printed } from '../cellText.js';

/**
 * Brings every date to the first object that names its moment, so a Map tells cells apart by the value they
 * hold: a number, a text or a boolean by type and value, a date by its moment, any other object only by itself.
 */
export function oneObjectPerDate(): (cell: unknown) => unknown {
  const dates = new Map<number, Date>();
  return cell => {
    if (!(cell instanceof Date)) return cell;
    const at = cell.getTime();
    if (!dates.has(at)) dates.set(at, cell);
    return dates.get(at);
  };
}

/** What a value is called, so that a person sees a name: one that prints as nothing, such as an empty list, is written in full. */
const nameOf = (value: unknown): string => {
  const name = printed(value);
  return name.trim() === '' ? cellString(value) : name;
};

/**
 * The label each of these cells is drawn under, or undefined for a cell that has none.
 * A label stands for one value: where 1 and "1" would share it, neither has it, so nobody merges them.
 * Two lists with the same content are two values.
 */
export function cellLabels(cells: readonly unknown[]): (cell: unknown) => string | undefined {
  const valueOf = oneObjectPerDate();
  const values = [...new Set(cells.map(valueOf))];
  let labels = values.map(nameOf);
  // String(date) stops at the second, so where two values print alike the dates are written in full
  if (new Set(labels).size < values.length) labels = values.map((value, i) => value instanceof Date ? cellString(value) : labels[i]!);
  const owners = new Map<string, number>();
  labels.forEach((label, i) => owners.set(label, owners.has(label) ? -1 : i));
  const labelOf = new Map(values.map((value, i) => [value, owners.get(labels[i]!) === i ? labels[i] : undefined]));
  return cell => labelOf.get(valueOf(cell));
}
