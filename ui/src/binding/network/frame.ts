import type { Network, NetworkColumns, NetworkPicture } from 'vizfootprint/interaction';
import type { RenderSelection } from '../../contract/types.js';

/** Experimental. What one completed draw of a network showed. */
export interface NetworkFrame {
  readonly network: Network;
  readonly picture: NetworkPicture;
  /** The columns `networkOf` read. */
  readonly columns: NetworkColumns;
  readonly title?: string | undefined;
  /** What a person calls the three columns, for example `caller` and `called`. The column names, when absent. */
  readonly labels?: { readonly node?: string; readonly source?: string; readonly target?: string } | undefined;
  /** What is selected as it reaches the nodes: `selectionForView(selections, 'recipe~items')`. */
  readonly selection?: RenderSelection | undefined;
  /** The same for the edges. */
  readonly edgeSelection?: RenderSelection | undefined;
}

/** The names of the three columns, as a person reads them. */
export const labelsOf = ({ columns, labels }: Pick<NetworkFrame, 'columns' | 'labels'>) => ({
  node: labels?.node ?? columns.key, source: labels?.source ?? columns.source, target: labels?.target ?? columns.target,
});
