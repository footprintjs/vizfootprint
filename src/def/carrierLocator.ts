import { canonicalText } from '../name/index.js';

/** The same locator contract applies to a table source and a resource declaration. */
export function validateCarrierLocator(raw: Record<string, unknown>, where: string, problems: string[]): void {
  if (raw.via === 'inline' && raw.at === undefined) problems.push(`${where}.at must carry the payload when via is inline`);
  if ((raw.via === 'file' || raw.via === 'http') && (typeof raw.at !== 'string' || raw.at.length === 0)) {
    problems.push(`${where}.at must be a path or URL string when via is ${String(raw.via)}`);
  }
  if (raw.via === 'host') {
    const locator = Object.getOwnPropertyDescriptor(raw, 'at');
    if (!locator?.enumerable || !('value' in locator) || locator.value === undefined) {
      problems.push(`${where}.at must be declared as plain locator data when via is host`);
      return;
    }
    try {
      canonicalText(locator.value);
    } catch (error) {
      problems.push(`${where}.at: ${(error as Error).message}`);
    }
  }
}
