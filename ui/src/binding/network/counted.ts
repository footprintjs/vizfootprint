// NUMBERS IN A SENTENCE, for every word this folder says.
export const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
// `1 node with no key`, `2 nodes with no key`, or nothing. `them` is `rest` where it speaks of several.
export const some = (n: number, one: string, rest = '', them = rest): string[] => (n > 0 ? [`${count(n, one)}${n === 1 ? rest : them}`] : []);
// `Not drawn: 1 node with no key, 2 edges with an end missing.` or nothing.
export const list = (lead: string, parts: readonly string[]): string[] => (parts.length ? [`${lead}${parts.join(', ')}.`] : []);
