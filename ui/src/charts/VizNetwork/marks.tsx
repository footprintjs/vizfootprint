/**
 * ONE NODE AND ONE EDGE OF THE PICTURE. The library's own part is the same around every drawing: the group that fades,
 * the focus ring and the tooltip. Inside it stands the host's drawing, or the plain one, which also takes the place of
 * a drawing that threw. A mark is drawn again only when something it is given changes.
 */
import { Component, memo, useEffect, type CSSProperties, type JSX, type ReactNode, type Ref } from 'react';
import { dimClass } from '../../primitives/useSelection.js';
import type { NetworkEdgeKind } from '../edgeKinds/types.js';
import type { NetworkEdgeMark, NetworkMarkState, NetworkNodeMark, NetworkNodeShape } from './types.js';

/** Told once for each mark whose drawing threw, and again with nothing when that mark is gone or draws again. */
export type ReportThrown = (what: 'node' | 'edge', error: unknown, change: 1 | -1) => void;

interface SlotProps<Mark> {
  readonly what: 'node' | 'edge';
  readonly draw: ((mark: Mark) => ReactNode) | undefined;
  readonly mark: Mark;
  /** The host's own node or edge in the mark: a new one is another try. */
  readonly given: unknown;
  readonly plain: ReactNode;
  readonly reportThrown: ReportThrown;
}

type PlainlyProps = Pick<SlotProps<never>, 'what' | 'given' | 'plain' | 'reportThrown'> & { readonly draw: unknown; readonly error: unknown };
function Plainly({ what, error, draw, given, plain, reportThrown }: PlainlyProps): ReactNode {
  // a hover asks the same drawing for the same mark again: whatever it throws then, it is the trouble already told
  useEffect(() => {
    reportThrown(what, error, 1);
    return () => reportThrown(what, error, -1);
  }, [what, draw, given, reportThrown]);
  return plain;
}

/** What the host's function answered. React blames the parent of what it cannot draw, and a boundary catches only what is below it. */
const Answer = ({ drawn }: { readonly drawn: ReactNode }): JSX.Element => <>{drawn}</>;

/** The host's drawing is a boundary of its own. What the function throws is caught in the call, so also on a server. */
class Slot<Mark> extends Component<SlotProps<Mark>, { readonly thrown?: { readonly error: unknown; readonly draw: unknown; readonly given: unknown } }> {
  override state: { readonly thrown?: { readonly error: unknown; readonly draw: unknown; readonly given: unknown } } = {};

  /** Something inside the drawing threw. Another drawing, or another mark, is another try. */
  override componentDidCatch(error: unknown): void {
    this.setState({ thrown: { error, draw: this.props.draw, given: this.props.given } });
  }

  override render(): ReactNode {
    const { what, draw, mark, given, plain, reportThrown } = this.props;
    const { thrown } = this.state;
    const plainly = (error: unknown) => <Plainly what={what} error={error} draw={draw} given={given} plain={plain} reportThrown={reportThrown} />;
    if (draw === undefined) return plain;
    if (thrown?.draw === draw && thrown.given === given) return plainly(thrown.error);
    try {
      return <Answer drawn={draw(mark)} />;
    } catch (error) {
      return plainly(error);
    }
  }
}

const stateClass = ({ selected, excluded }: NetworkMarkState): string => (excluded ? ' vzf-excluded' : selected ? ' vzf-selected' : '');
const outline = (shape: NetworkNodeShape, grow: number, className: string, fill: string, style?: CSSProperties): JSX.Element => ('r' in shape
  ? <circle className={className} r={shape.r + grow} fill={fill} style={style} />
  : <rect className={className} fill={fill} x={-shape.width / 2 - grow} y={-shape.height / 2 - grow} width={shape.width + 2 * grow} height={shape.height + 2 * grow} rx={3 + grow} style={style} />);

type Flat<Mark extends { readonly state: NetworkMarkState }> = Omit<Mark, 'state'> & NetworkMarkState;
const stateOf = ({ selected, excluded, reached, pointed, focused, dimmed }: NetworkMarkState): NetworkMarkState => ({ selected, excluded, reached, pointed, focused, dimmed });
interface Drawing<Mark> {
  readonly draw: ((mark: Mark) => ReactNode) | undefined;
  /** Shown as a tooltip, while the pointer is on the mark. */
  readonly words: string | undefined;
  readonly paint: string | undefined;
  readonly reportThrown: ReportThrown;
}

export const NodeMark = memo(function NodeMark({ draw, words, paint, reportThrown, body, node, x, y, shape, edgeCount, edgesIn, edgesOut, textScale, channels, ...flags }: Flat<NetworkNodeMark> & Drawing<NetworkNodeMark> & { readonly body: Ref<SVGGElement> | undefined }): JSX.Element {
  const state = stateOf(flags);
  const mark: NetworkNodeMark = { node, x, y, shape, edgeCount, ...(edgesIn !== undefined && { edgesIn, edgesOut }), state, textScale, channels };
  return (
    <g transform={`translate(${x},${y})`} data-node={node.id}>
      <g ref={body} className={`vzf-net-body${dimClass(!state.dimmed)}`}>
        <Slot what="node" draw={draw} mark={mark} given={node} reportThrown={reportThrown} plain={outline(shape, 0, `vzf-dot${stateClass(state)}`, 'var(--vzf-brand)', paint === undefined ? undefined : { fill: paint })} />
      </g>
      {state.focused && outline(shape, 3, 'vzf-net-ring', 'none')}
      {words !== undefined && <title>{words}</title>}
    </g>
  );
});

/** What paints a line of this kind, in the drawing and in the legend alike. The dash is not in it, and neither is the gap of a double line. */
export const kindClass = (kind: NetworkEdgeKind | undefined): string => (kind ? ` vzf-net-kind${kind.light ? ' vzf-net-light' : ''}${kind.line === 'double' ? ' vzf-net-double' : ''}` : '');

const corners = (points: NonNullable<NetworkEdgeMark['arrow']>): string => points.map(({ x, y }) => `${x},${y}`).join(' ');
/** The same line up to the foot of its arrowhead: two thin lines beside the tip would hide which way it points. A path ends with its last point. */
const toFoot = (path: string, [, a, b]: NonNullable<NetworkEdgeMark['arrow']>): string => path.replace(/[^ L]+$/, `${(a!.x + b!.x) / 2},${(a!.y + b!.y) / 2}`);

export const EdgeMark = memo(function EdgeMark({ draw, words, paint, dash, reportThrown, edge, path, points, middle, arrow, kind, ...flags }: Flat<NetworkEdgeMark> & Drawing<NetworkEdgeMark> & { readonly dash: string | undefined }): JSX.Element {
  const state = stateOf(flags);
  const mark: NetworkEdgeMark = { edge, path, points, middle, ...(arrow && { arrow }), ...(kind && { kind }), state };
  const double = kind?.line === 'double', line = double && arrow ? toFoot(path, arrow) : path;
  return (
    <g data-edge="">
      {state.focused && <path className="vzf-net-ring" d={path} />}
      <g className={`vzf-net-body${dimClass(!state.dimmed)}`}>
        <Slot what="edge" draw={draw} mark={mark} given={edge} reportThrown={reportThrown} plain={(
          <g className={`vzf-net-edge${kindClass(kind)}${stateClass(state)}${state.pointed ? ' vzf-net-pointed' : ''}`} style={paint === undefined ? undefined : { color: paint }}>
            <path d={line} style={dash === undefined ? undefined : { strokeDasharray: dash }} />
            {double && <path className="vzf-net-gap" d={line} />}
            {arrow && <polygon points={corners(arrow)} />}
          </g>
        )} />
      </g>
      {words !== undefined && <title>{words}</title>}
    </g>
  );
});
