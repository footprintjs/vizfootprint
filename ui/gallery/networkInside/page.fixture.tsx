import type { Row } from 'vizfootprint/data';
import { layered } from 'vizfootprint/analysis';
import { accessibleDark, accessibleLight, TOKEN_VARS, tokensToCSSVars } from 'vizfootprint/theme';
import { shopDef } from '../../src/adapter/shop.fixture.js';
import { autoLayout, boxNode } from '../../src/charts/index.js';
import { mountShop } from '../../src/charts/VizNetwork/inside.coverage.helpers.js';

export type Theme = 'light' | 'dark';
export interface Size { readonly width: number; readonly height: number }
const themes = { light: tokensToCSSVars(accessibleLight), dark: tokensToCSSVars(accessibleDark) };

const place = (key: string, name: string, state: string | null, health: string | null, area: string | null = null, dept: string | null = null): Row => ({ place: key, name, state, health, area, dept });
/** Each box has a row of its own, for its name and how it is doing. The cellar has nothing in it yet. */
const PLACES: readonly Row[] = [
  place('front', 'Front of house', 'open', 'good', 'front'), place('back', 'Back of house', 'one stopped', 'bad', 'back'), place('cellar', 'Cellar', 'empty', null, 'cellar'),
  place('sales', 'Sales', 'open', 'good', 'front', 'sales'), place('bakery', 'Bakery', 'one stopped', 'bad', 'back', 'bakery'), place('store', 'Store', 'low', 'warning', 'back', 'store'),
  place('door', 'Front door', 'open', 'good', 'front'), place('till', 'Till', 'open', 'good', 'front', 'sales'), place('scales', 'Scales', 'open', 'good', 'front', 'sales'),
  place('oven', 'Oven', 'stopped', 'bad', 'back', 'bakery'), place('mixer', 'Mixer', 'open', 'good', 'back', 'bakery'), place('table', 'Table', 'open', 'good', 'back', 'bakery'),
  place('shelf', 'Shelf', 'low', 'warning', 'back', 'store'), place('fridge', 'Fridge', 'open', 'good', 'back', 'store'), place('van', 'Van', 'open', 'good'),
];
const ASKS: readonly Row[] = ([['door', 'till'], ['till', 'scales'], ['till', 'oven'], ['till', 'shelf'], ['oven', 'table'], ['table', 'mixer'], ['mixer', 'shelf'], ['table', 'fridge'], ['shelf', 'van'], ['fridge', 'van']])
  .map(([from, to], at) => ({ ask: `ask${at}`, from, to, how: at % 4 === 1 ? 'phone' : 'hand' }));

/** The shop on the page, with the list of faults that follows. `text` is how many times larger the letters are. With `kinds` it has so many asks, each of a kind of its own. */
export async function open(theme: Theme, size: Size, text = 1, kinds = 0) {
  const main = document.querySelector('main')!;
  document.body.style.background = theme === 'dark' ? 'black' : 'white';
  document.body.style.color = theme === 'dark' ? 'white' : 'black';
  main.style.width = `${size.width}px`;
  const el = main.appendChild(document.createElement('div')), list = main.appendChild(document.createElement('ul'));
  const asks = kinds ? Array.from({ length: kinds }, (_, at): Row => ({ ...ASKS[at % ASKS.length]!, ask: `ask${at}`, how: `way ${at}` })) : ASKS;
  const def = shopDef({ places: { rows: PLACES, key: 'place', levels: ['area', 'dept'], boxRows: true } as never, asks: { rows: asks, key: 'ask' } });
  const shop = await mountShop(el, {
    def, size, theme: { ...themes[theme], [TOKEN_VARS.typography.scale]: String(text) }, nodeChannels: { label: 'name', status: 'state', tone: 'health' }, edgeChannels: { kind: 'how' },
    renderer: { node: boxNode(), layout: autoLayout(layered), edgeKeyField: 'ask', kinds: { hand: { label: 'By hand' }, phone: { label: 'By phone', line: 'dashed' } } },
  });
  const follow = async () => {
    const answer = await shop.session.viewQuery({ viewId: 'faults~rows' });
    list.replaceChildren(...(answer as unknown as { readonly rows: readonly Row[] }).rows.map((row) => Object.assign(document.createElement('li'), { textContent: `${String(row['fault'])} ${String(row['place'])}` })));
  };
  shop.maps.subscribe(() => void follow());
  await follow();
  return { acts: () => shop.session.commits('path').map(({ field, value }) => [field, value]), status: () => shop.maps.getState().status };
}
