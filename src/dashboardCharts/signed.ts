/** A signed measure cannot use the comparison chart's zero-to-peak scale. */
export const signedComparison = Object.freeze(new Error('Comparison bars need nonnegative measurements.'));
