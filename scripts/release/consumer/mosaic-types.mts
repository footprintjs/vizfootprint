import { selection } from './mosaic-peer.mjs';
import { mosaicSelection } from 'vizfootprint/mosaic';
import type { SelectionPort } from 'vizfootprint/selection';

const port = mosaicSelection(selection);
const shared: SelectionPort = port;
const native: typeof selection = port.native().selection;
// @ts-expect-error A clause list cannot stand in for a native Selection.
mosaicSelection(selection.clauses);
