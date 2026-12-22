import { createRoot } from 'react-dom/client';
import { accessibleDark, accessibleLight, tokensToCSSVars } from 'vizfootprint/theme';
import { VizNetwork } from '../../src/charts/VizNetwork.js';
import { openBakery, type BakeryOptions } from '../../src/charts/VizNetwork/session.coverage.helpers.js';

export type Theme = 'light' | 'dark';
const themes = { light: tokensToCSSVars(accessibleLight), dark: tokensToCSSVars(accessibleDark) };

function place(theme: Theme, size: { readonly width: number; readonly height: number }): HTMLElement {
  document.body.style.background = theme === 'dark' ? 'black' : 'white';
  const el = document.querySelector('main')!;
  el.style.width = `${size.width}px`;
  return el;
}

/** The bakery as a real session draws it: a declared direction and edges to press. */
export async function session(theme: Theme, size: { readonly width: number; readonly height: number }, renderer: BakeryOptions['renderer'] = { edgeKeyField: 'step' }) {
  const { sent, session: { log } } = await openBakery(place(theme, size), { theme: themes[theme], size, renderer });
  return { sent, log };
}

/** The same shop as a host without a session draws it: boxes of its own, and a caption on the edge in hand. */
export function boxes(theme: Theme, size: { readonly width: number; readonly height: number }) {
  const names = ['Flour', 'Water', 'Dough', 'Bread', 'Toast'];
  const at = [[0, 4], [0, 0], [2, 2], [4, 2], [6, 2]] as const;
  const joins = [[0, 2, 'mix'], [1, 2, 'pour'], [2, 3, 'bake'], [3, 4, 'slice'], [2, 2, 'rest']] as const;
  createRoot(place(theme, size)).render(
    <div className="vzf" style={themes[theme]}>
      <VizNetwork
        {...size} keyField="item" directed edgeLabelsOnFocus onEmit={() => {}} edgePress={{ field: 'step', emit: () => {} }}
        nodes={names.map((name, i) => ({ id: name, x: at[i]![0], y: at[i]![1], row: { item: name } }))}
        edges={joins.map(([from, to, label]) => ({ source: names[from]!, target: names[to]!, sx: at[from][0], sy: at[from][1], tx: at[to][0], ty: at[to][1], label, row: { step: label } }))}
        node={{
          shape: (node, { textScale }) => ({ width: (24 + 8 * node.id.length) * textScale, height: 28 * textScale }),
          draw: ({ node, shape, state }) => ('width' in shape ? (
            <>
              <rect x={-shape.width / 2} y={-shape.height / 2} width={shape.width} height={shape.height} rx={6} style={{ fill: 'var(--vzf-surface)', stroke: 'var(--vzf-ink)', strokeWidth: state.selected ? 3 : 1 }} />
              <text textAnchor="middle" dominantBaseline="central" fontSize={13} style={{ fill: 'var(--vzf-ink)' }}>{node.id}</text>
            </>
          ) : null),
        }}
      />
    </div>,
  );
}
