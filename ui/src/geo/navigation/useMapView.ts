import { useState } from 'react';
import type { ChartEmission } from 'vizfootprint/selection';
import type { SessionView, DescribeOutcome } from '../../adapter/sessionView.js';
import { useViewInteractions } from '../../adapter/useViewInteractions.js';
import { useSessionView } from '../../adapter/useSessionView.js';
import { selectedSet } from '../../primitives/useSelection.js';
import { mapCameraNote, readMapCamera } from './record.js';
import { fitCamera, sameCamera, type MapCamera } from '../frame/camera.js';

/** Regions share the chart selection channel. Only a confirmed move can write a layout note. */
export function useMapView(view: SessionView, viewId: string, revision: string) {
  const at = useSessionView(view);
  const interaction = useViewInteractions(view, viewId);
  const camera = readMapCamera(at, viewId, revision);
  const set = selectedSet(undefined, interaction.selection);
  const [notice, report] = useState('');
  const result = (outcome: DescribeOutcome) => report(outcome.ok ? '' : outcome.sentence);

  return {
    cursor: at.cursor,
    selection: interaction.selection,
    selectedNames: set.exclude ? [] : set.values.map(String),
    notice,
    camera,
    onEmit: (emission: ChartEmission) => {
      void interaction.onEmit(emission).then(result);
    },
    commit(next: MapCamera) {
      if (sameCamera(camera ?? fitCamera, next)) return;
      const note = mapCameraNote(viewId, revision, next);
      void view.setLayoutNote(note, { at, as: 'user' }).then(result);
    },
  };
}
