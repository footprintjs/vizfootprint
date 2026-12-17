/**
 * Desk prose, proposals and tabs follow the surrounding VizTheme. The inline
 * properties also supply light fallbacks for standalone figures and give a
 * host's explicit Desk tokens precedence. Chart tokens remain scoped to UI.
 */
import type { CSSProperties } from 'react';

/** One name the desk draws with. The CSS variable is `--vzfs-<name in kebab>`. */
export type DeskTokenName =
  /** Text on a control surface. */
  | 'ink'
  /** A prose slot whose basis moved — stale, said in colour and never hidden. */
  | 'stale'
  /** The proposal chip's text, ground and hairline. */
  | 'draftInk'
  | 'draftBg'
  | 'draftLine'
  /** A hairline: a tab, a small button, a rule between things. */
  | 'rule'
  /** The selected tab's text and ground. */
  | 'tabInk'
  | 'tabOn'
  /** A control's own ground. */
  | 'paper'
  /** An answer that landed, or a proposal admitted. */
  | 'ok'
  /** A refusal, in the colour a refusal is said in. */
  | 'danger'
  /** The smallest type: a slot name, a readout, a hint. */
  | 'textXs'
  /** Small type: a chip, a figure's refusal. */
  | 'textSm'
  /** The desk's own prose size. */
  | 'textMd'
  /** A panel's body. */
  | 'textLg'
  /** The line height prose is set at. */
  | 'lineHeight'
  /** The face a column name, a commit id or a slot label is set in. */
  | 'mono'
  /** The gap between things in a strip. */
  | 'gap'
  | 'gapSm'
  /** The padding inside a small box. */
  | 'pad'
  /** The corner a chip or a tab wears. */
  | 'radius';

/** kebab-case of a token name — `draftBg` → `draft-bg`. */
const kebab = (name: string): string => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** The CSS custom property a token is read through. */
export const deskTokenVar = (name: DeskTokenName): string => `--vzfs-${kebab(name)}`;

/** Keep the theme's status hues legible on both light and dark surfaces. */
export const DESK_TOKENS: Readonly<Record<DeskTokenName, string>> = {
  ink: 'var(--vzf-ink, #101826)',
  stale: 'var(--vzf-clay, #8a4b09)',
  draftInk: 'var(--vzfs-ink)',
  draftBg: 'var(--vzf-agent-tint, #fff7e6)',
  draftLine: 'var(--vzf-agent, #f0d9a8)',
  rule: 'var(--vzf-line, #d8dee4)',
  tabInk: 'var(--vzf-on-brand-tint, var(--vzfs-ink))',
  tabOn: 'var(--vzf-brand-tint, #dcefec)',
  paper: 'var(--vzf-surface, #ffffff)',
  ok: 'color-mix(in srgb, var(--vzf-ok-deep, #2f7d5b) 60%, var(--vzfs-ink))',
  danger: 'color-mix(in srgb, var(--vzf-danger-deep, #a83a3a) 60%, var(--vzfs-ink))',
  textXs: '11px',
  textSm: '12px',
  textMd: '12.5px',
  textLg: '13px',
  lineHeight: '1.5',
  mono: 'var(--vzf-font-mono, ui-monospace, Menlo, monospace)',
  gap: '8px',
  gapSm: '6px',
  pad: '10px',
  radius: '6px',
};

/** A host's overrides — any subset; the rest keep {@link DESK_TOKENS}. */
export type DeskTokens = Partial<Record<DeskTokenName, string>>;

/** Set all local properties on the root so nested desks can choose different overrides. */
export function deskTokenStyle(tokens: DeskTokens = {}): CSSProperties {
  const style: Record<string, string> = {};
  for (const name of Object.keys(DESK_TOKENS) as DeskTokenName[]) {
    style[deskTokenVar(name)] = tokens[name] ?? DESK_TOKENS[name];
  }
  return style as CSSProperties;
}

/**
 * The reader — how the desk's own components spell a token.
 *
 * `var(--vzfs-x)` with no fallback on purpose: the root always writes every
 * one, so a fallback here would be a second copy of the default and the two
 * would drift. If you see an unstyled desk, the root did not mount.
 */
export const T: Readonly<Record<DeskTokenName, string>> = Object.fromEntries(
  (Object.keys(DESK_TOKENS) as DeskTokenName[]).map((name) => [name, `var(${deskTokenVar(name)})`]),
) as Readonly<Record<DeskTokenName, string>>;
