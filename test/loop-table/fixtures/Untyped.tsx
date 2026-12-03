/** The form the reader cannot read: props typed `any` list no handler, so the reader must say so. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const Untyped = (props: any) => <div onClick={props.onTap} />;
