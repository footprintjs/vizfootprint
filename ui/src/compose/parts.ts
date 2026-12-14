import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import type { MarkScreen } from '../contract/locate.js';
import type { RecordKey, RecordRef } from './links/types.js';
import { address, observations, valueDomain, type Binding, type Domain } from './model.js';

export interface PlotProps {
  readonly id: string;
  readonly title: string;
  readonly data: readonly object[];
  readonly keyField: string;
  readonly width: number;
  readonly height: number;
  readonly domain?: Domain;
  readonly screen?: (address: string) => MarkScreen | undefined;
  readonly children: ReactNode;
}
export interface LayerProps extends Binding {
  readonly title?: string;
  readonly selectedKey?: RecordKey | null;
  readonly onSelect?: (key: RecordKey | null) => void;
  readonly recordRef?: (key: RecordKey) => RecordRef | undefined;
  readonly children: ReactNode;
}
export interface RuleProps { readonly value: number; readonly label: string }
export interface GlyphProps {
  readonly name: string;
  /** A visible SVG glyph centred on (0,0). The layer supplies targeting and interaction. */
  readonly children: (datum: { label: string; value: number; selected: boolean }) => ReactElement;
}

// Declarative children. A Plot reads the whole specification before mounting any layer.
function part<T>() {
  return function Part(_props: T): never { throw new Error('Use this chart part inside Plot.'); };
}
export const Layer = part<LayerProps>();
export const Rule = part<RuleProps>();
export const Glyph = part<GlyphProps>();
export const Dot = part<{ target?: true }>();
export const Bar = part<{ target?: true }>();
export const Stem = part<{ from?: number }>();

function shape(children: ReactNode) {
  let stem: number | undefined;
  let target: 'dot' | 'bar' | GlyphProps | undefined;
  Children.forEach(children, child => {
    if (isValidElement<ComponentProps>(child) && child.type === Stem && stem === undefined) {
      stem = child.props.from ?? 0;
    } else if (!target && isValidElement<GlyphProps>(child) && child.type === Glyph) {
      target = child.props;
    } else if (!target && isValidElement(child) && (child.type === Dot || child.type === Bar)) {
      target = child.type === Dot ? 'dot' : 'bar';
    } else if (child != null) throw new Error('Choose one target per layer and at most one stem.');
  });
  if (target === undefined) throw new Error('A layer needs a Dot, Bar or Glyph.');
  if (target === 'bar' && stem !== undefined) throw new Error('Use a stem with a Dot or Glyph. A Bar already has a baseline.');
  return { stem, target };
}
type ComponentProps = { from?: number };
export type Series = ReturnType<typeof series>;
function series(plot: PlotProps, layer: LayerProps) {
  const id = address(plot.id, layer.id);
  return { id, layer, ...shape(layer.children), ...observations(plot.data, plot.keyField, layer, plot.domain) };
}

export function plan(plot: PlotProps) {
  const layers: Series[] = [];
  let rule: RuleProps | undefined;
  for (const item of Children.toArray(plot.children)) {
    if (isValidElement<LayerProps>(item) && item.type === Layer) layers.push(series(plot, item.props));
    else if (!rule && isValidElement<RuleProps>(item) && item.type === Rule) rule = item.props;
    else throw new Error('Use Layer children and at most one Rule in a Plot.');
  }
  if (!layers.length || new Set(layers.map(l => l.id)).size !== layers.length)
    throw new Error('Expected at least one layer and unique layer IDs.');
  if (layers.some(l => !l.layer.unit.trim() || l.layer.unit !== layers[0]!.layer.unit))
    throw new Error('All layers on this scale need the same unit.');
  const domain = valueDomain(layers, plot.domain, rule?.value);
  for (const { stem, target } of layers) {
    const base = target === 'bar' ? 0 : stem;
    if (base !== undefined && !(base >= domain[0] && base <= domain[1]))
      throw new Error('The baseline must fall within the domain.');
  }
  return { layers, domain, rule };
}
