import { selectionForView } from 'vizfootprint-ui';
import { areaChoice, areas, barLabel } from './selection.mjs';

export function outline(viewId, field, values) {
  if (values.length < 2) return { selected: values[0] ?? null };
  const clause = { viewId, field, kind: 'match', value: { values } };
  return { selection: selectionForView([clause], viewId) };
}

export function barControls(viewId, field, state, select) {
  if (state.tab === 'map') return {
    ...outline(viewId, field, areas(state.selected).map(barLabel)),
    onEmit: select && (event => select(areaChoice(event))),
  };
  // The other datasets show a breakdown for one year or sector.
  return { selected: state.selected, onEmit: select && (event => {
    if (event.encoding.kind === 'point') select(event.rawValue);
  }) };
}
