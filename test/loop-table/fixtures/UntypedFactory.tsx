/** A component from a factory the checker cannot type: the reader cannot tell, so it must say so. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const anything: any = () => () => null;
export const Mystery = anything('x');
