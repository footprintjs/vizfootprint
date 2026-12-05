import { admitHostLocator, type HostDeclarations } from './hostLocator/admission.js';

/** The same locator contract applies to a table source and a resource declaration. */
export function validateCarrierLocator(raw: Record<string, unknown>, where: string, problems: string[], admitted?: HostDeclarations): void {
  if (raw.via === 'inline' && raw.at === undefined) problems.push(`${where}.at must carry the payload when via is inline`);
  if ((raw.via === 'file' || raw.via === 'http') && (typeof raw.at !== 'string' || raw.at.length === 0)) {
    problems.push(`${where}.at must be a path or URL string when via is ${String(raw.via)}`);
  }
  if (raw.via === 'host') {
    admitHostLocator({ raw, where }, problems, admitted);
  }
}
