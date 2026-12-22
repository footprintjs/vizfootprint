/** An invented bakery: what goes into what. One item has no name yet, one step uses something nobody keeps, and butter goes in twice. */
const NAMES = ['flour', 'water', 'starter', 'butter', 'salt', 'dough', 'bread', 'croissant', 'toast'];
const STEPS = [
  ['flour', 'starter'], ['water', 'starter'], ['starter', 'starter'], ['flour', 'dough'], ['water', 'dough'], ['starter', 'dough'],
  ['dough', 'bread'], ['dough', 'croissant'], ['butter', 'croissant'], ['butter', 'croissant'], ['bread', 'toast'], ['yeast', 'dough'],
];

export const columns = { key: 'item', source: 'uses', target: 'makes', edgeKey: 'step' };

/** The same two tables with the name as the key, or with a number. */
export function bakery(numbers) {
  const keyOf = name => (numbers ? (name === 'yeast' ? 99 : NAMES.indexOf(name) + 1) : name);
  return {
    items: [...NAMES.map(name => ({ item: keyOf(name), name })), { item: null, name: 'unnamed' }],
    steps: STEPS.map(([uses, makes], i) => ({ step: i + 1, uses: keyOf(uses), makes: keyOf(makes) })),
  };
}
