import { checkPlainHostLocator } from './plain.js';

type HostDeclaration = { raw: Record<string, unknown>; where: string };

/** Build-time custody of locators already admitted by the shared validator. */
export type HostDeclarations = HostDeclaration[];

function checkDeclaration({ raw }: HostDeclaration, seal: boolean): void {
  if (seal) Object.freeze(raw);
  const locator = Object.getOwnPropertyDescriptor(raw, 'at');
  if (!locator?.enumerable || !('value' in locator) || locator.value === undefined) {
    throw new TypeError('declare an own, enumerable plain locator when via is host');
  }
  checkPlainHostLocator(locator.value, seal);
}

/** Refuse at the declaration path, including when a reflective operation on the supplied data fails. */
function judgeHostLocator(declaration: HostDeclaration, problems: string[], seal: boolean): boolean {
  try {
    checkDeclaration(declaration, seal);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'the plain locator could not be read';
    problems.push(`${declaration.where}.at: ${message}`);
    return false;
  }
}

/** Pin the originally admitted fields before computing the revision or awaiting any adapter. */
export function sealHostLocators(admitted: HostDeclarations, problems: string[]): void {
  for (const declaration of admitted) judgeHostLocator(declaration, problems, true);
}

export function admitHostLocator(declaration: HostDeclaration, problems: string[], admitted?: HostDeclarations): void {
  if (judgeHostLocator(declaration, problems, false)) admitted?.push(declaration);
}
