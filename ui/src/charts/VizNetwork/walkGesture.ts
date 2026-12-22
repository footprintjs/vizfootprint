/**
 * THE WALK A NODE OFFERS NOW: what an alt-click on it sends, and the same in words. One reader, so the click does what
 * the words say, in either drawing.
 */
import type { SelfSelectedNeighbourhood } from '../../contract/selection.js';
import { walkEmission } from '../../primitives/pointSelect.js';
import { slotValue } from '../../primitives/slotValues.js';
import { askOf, landedWords, walkWords } from './layout.js';
import type { NetworkNode, NetworkWalk } from './types.js';

export interface WalkGesture {
  /** Ask for the walk an alt-click on this node means, in the edges layer's voice. */
  readonly send: (node: NetworkNode) => void;
  /** The same in words, to stand after `alt-click`: `to clear the path`, `for its neighbourhood`. */
  readonly words: (id: string) => string;
}

/** `nameOf` says an id in a sentence, where its text is not how a person says it. */
export function walkGesture(walk: NetworkWalk, walked: SelfSelectedNeighbourhood | null, liveSeed: string | null, nameOf = (id: string) => id): WalkGesture {
  const { question } = walk;
  /**
   * The live walk, when THIS node is the one it started from — `null` for every
   * other node. Its own gesture is the one that CLEARS the walk, and the body
   * comes back with the answer so the words can name the walk being cleared
   * (`landedWords`) without asking the picker.
   *
   * `liveSeed === id` is the whole test: a node id is a string here, so a walk
   * with no named seed (`liveSeed === null`) matches no node.
   */
  const walkedFrom = (id: string): SelfSelectedNeighbourhood | null => (liveSeed === id ? walked : null);

  /**
   * Is this frame asking for a PATH, and is there a seed to run one FROM? Then
   * the next alt-click names the far end.
   *
   * The seed comes off the FOLD, whatever derivation landed it: a picker moved
   * to `'path'` while an ego walk is in force runs the path from THAT walk's
   * seed, because the chart remembers no click and the trace is the only thing
   * that can say where the reader is. `label` is the seed as this frame names
   * it; `seed` is the DATA-space value the fold recorded, which is what the
   * emission has to carry.
   */
  const pathFrom: { readonly label: string; readonly seed: unknown } | null =
    question?.derivation === 'path' && walked !== null && liveSeed !== null ? { label: nameOf(liveSeed), seed: walked.seed } : null;

  return {
    send(node) {
      // WHAT IS SENT is a key and never its text: the node's own, as the edges hold it
      const key = walk.keyOf === undefined ? slotValue(node.id, node.cell) : walk.keyOf(node);
      // the words' own test, so the click does what they say, however `keyOf` spells the key
      if (walkedFrom(node.id) !== null) walk.emit(walkEmission(walk.field, null));
      else if (pathFrom !== null) walk.emit(walkEmission(walk.field, pathFrom.seed, { derivation: 'path', to: key }));
      else walk.emit(walkEmission(walk.field, key, askOf(question)));
    },
    // Three states in path mode, because a path is asked in two clicks and the reader must be told which
    // one they are about to make; one state everywhere else.
    words(id) {
      // the CLEAR arm names the walk IN FORCE and not the one the picker is set to: the two can
      // disagree (a walk arrives from a seek, an agent or a saved picture), and what this click
      // clears is what is on screen — so the words come off the landed body (`landedWords`).
      const clearing = walkedFrom(id);
      if (clearing !== null) return `to clear ${landedWords(clearing)}`;
      if (pathFrom !== null) return `for the path from ${pathFrom.label}`;
      if (question?.derivation === 'path') return 'to start a path here';
      return `for ${walkWords(question)}`;
    },
  };
}
