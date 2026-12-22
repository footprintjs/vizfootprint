/** What an agent does when a person presses the button under an example: one ordinary act, sent the way a model sends it. */
export interface Ask {
  /** The button, after “Let an agent”. */
  readonly name: string;
  readonly act: Readonly<Record<string, unknown>> & { readonly viewId: string };
  readonly intent: string;
  /** The filter line of the strip afterwards. */
  readonly reads: string;
}

const drink = (value: string): Ask => ({ name: `pick ${value}`, act: { viewId: 'drinks', field: 'drink', value }, intent: `look at ${value} alone`, reads: `drink = ${value}` });
/** In every example that stands on the café’s orders. */
const DRINKS = ['Mocha', 'Tea', 'Cocoa'].map(drink);

type Layer = 'things' | 'steps';
const pick = (layer: Layer, field: string, value: string, intent: string, name = `pick ${value}`): Ask => ({ name, act: { viewId: `kitchen~${layer}`, field, value }, intent, reads: `${field} = ${value}` });
const thing = (value: string, intent: string) => pick('things', 'thing', value, intent);
const walk = (seed: string, derivation: 'upstream' | 'downstream', asks: string, found: string, intent: string): Ask => ({
  name: `ask ${asks}`, act: { viewId: 'kitchen~steps', field: 'from', seed, walk: { derivation } }, intent, reads: `${asks}: ${found}`,
});
/** In the examples that stand on the kitchen, each its own. */
const KITCHEN: Readonly<Record<string, readonly Ask[]>> = {
  arrows: [thing('Brewer', 'see what goes in and out'), thing('Steamer', 'compare it with the brewer')],
  kinds: [pick('steps', 'how', 'hot', 'see what can burn', 'pick what is hot'), pick('steps', 'how', 'cold', 'see what comes from the tap and the fridge', 'pick what is cold')],
  layouts: [thing('Steamer', 'follow it from one layout to the next'), thing('Water', 'follow the tap')],
  boxes: [thing('Milk', 'none is left'), thing('Syrup', 'one kilo is left')],
  reach: [
    walk('Milk', 'downstream', 'what Milk reaches', '4 things', 'none is left, so see what stops'),
    walk('Mocha', 'upstream', 'what leads to Mocha', '6 things', 'see all it waits for'),
  ],
  drawn: [thing('Cocoa', 'see what goes into it'), thing('Tea', 'the one drink still on sale')],
  inside: [
    pick('things', 'area', 'Bar', 'more than half of the care goes there', 'open the Bar'),
    pick('things', 'corner', 'Machines', 'and nearly all of that to two machines', 'open the Machines'),
  ],
};

export const asksOf = (id: string): readonly Ask[] => KITCHEN[id] ?? DRINKS;
