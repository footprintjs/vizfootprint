/** A component returned by a factory: the call holds no JSX, the factory does. */
function makeChip(tone: string) {
  return (props: { readonly label: string; readonly onDismiss?: () => void }) => <span className={tone} onClick={props.onDismiss}>{props.label}</span>;
}
export const SoftChip = makeChip('soft');

/** A capitalised value from a call that is not a component: no call signature, so it is not read. */
export const DEFAULT_TONES = Object.freeze(['soft', 'loud']);
