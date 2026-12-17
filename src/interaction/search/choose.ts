export type Strategy = 'auto' | 'scan' | 'grid' | 'kd-tree';

/** Choose once per snapshot, before seeing a gesture. Both builders use this rule. */
export function automaticStrategy(count: number): 'scan' | 'kd-tree' {
  return count < 512 ? 'scan' : 'kd-tree';
}
