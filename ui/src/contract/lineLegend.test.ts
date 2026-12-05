// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { createSessionView, sessionSource } from '../adapter/sessionView.js';
import { frameFor, viewFrameFor, type ViewFrameRequest } from '../adapter/frame.js';
import { layeredRenderer, lineRenderer } from './renderers.js';
import { emptySelection } from './selection.js';
import { RENDERER_PROTOCOL_VERSION } from './types.js';

const rows = ['West','East','North'].flatMap((region, n) => [1, 4].map(x => ({ x, y: x + n * 10, region })));
const encodings = { x: 'x', y: 'y', color: 'region' };
const channels = ['x','y','color'];
const layers = ['top','bottom'].map(layerId => ({ layerId, table:'data', chartKind:'line', channels, initial:encodings }));
const columns = { x:{type:'number' as const}, y:{type:'number' as const}, region:{type:'string' as const} };
const wanted = ['North','West','North','unknown'];
const cases = [
  {typed:false, stacked:false}, {typed:true, stacked:false},
  {typed:false, stacked:true}, {typed:true, stacked:true},
];

it.each(cases)('keeps marks and names on session updates (typed=$typed, layered=$stacked)', async ({typed, stacked}) => {
  const frame: NonNullable<ViewFrameRequest['frame']> = stacked ? { x:{mode:'shared'}, y:{mode:'shared'} } : { x:{basis:'table'} };
  const session = buildDashboard({
    meta:{title:'Trend'}, defaultTable:'data', data:{data:{rows,...(typed ? {columns} : {})}},
    actors:{v:{actor:'user',label:'Trend'}},
    encodings:[{viewId:'v',chartKind:'line',channels,initial:encodings,frame,...(stacked ? {layers} : {})}],
  }).createSession({as:'user'});
  const store = createSessionView(sessionSource(session),{as:'user'});
  const renderer = stacked ? layeredRenderer({layers:{
    top:{kind:'line',legend:wanted,colorOf:()=>'red'}, bottom:{kind:'line',legend:['West'],colorOf:()=>'blue'},
  }}) : lineRenderer({legend:wanted});
  const el = document.createElement('div');
  const handle = renderer.mount(el,{viewId:'v',protocolVersion:RENDERER_PROTOCOL_VERSION,
    callbacks:{emit:vi.fn(),hover:vi.fn(),navigate:vi.fn(),reencodeRequest:vi.fn()}});
  try {
    await store.refresh();
    const state = store.getState();
    const request = {viewId:'v',columns:state.columns as ViewFrameRequest['columns'],frame:state.views[0]!.frame!};
    const stack = layers.map(layer => ({...layer,rows,encodings}));
    const span = stacked ? await frameFor(session,{...request,layers:stack})
      : await viewFrameFor(session,{...request,chartKind:'line',table:'data',encodings});
    const draw = (current:typeof rows) => handle.update({rows:current,encodings,frame:span,selection:emptySelection('v'),
      hover:null,theme:{},size:{width:180,height:300},...(stacked ? {layers:stack.map(layer=>({...layer,rows:current}))} : {})});
    draw(rows);
    const lines = [...el.querySelectorAll('.vzf-line')];
    expect(lines).toHaveLength(stacked ? 2 : 1);
    for (const svg of lines) expect(svg.querySelectorAll('.vzf-line-series')).toHaveLength(3);
    if (stacked) {
      expect(el.querySelector('.vzf-frame-plot .vzf-line-legend')).toBeNull();
      const lists = [...el.querySelectorAll('.vzf-frame-keys ul')];
      expect(lists.map(list => list.getAttribute('aria-label'))).toEqual(['Series for top','Series for bottom']);
      expect(lists.map(list => [...list.children].map(li=>li.textContent))).toEqual([['West','North'],['West']]);
      expect(lists.map(list => list.querySelector('span')!.style.backgroundColor)).toEqual(['red','blue']);
      expect(el.querySelector('.vzf-frame-plot .vzf-frame-keys')).toBeNull();
      expect(el.querySelector('.vzf-frame-plot')!.nextElementSibling).toBe(el.querySelector('.vzf-frame-keys'));
      expect(lines[0]!.querySelector('path.vzf-line-path')!.getAttribute('d')).toEqual(lines[1]!.querySelector('path.vzf-line-path')!.getAttribute('d'));
    } else {
      expect([...el.querySelectorAll('.vzf-line-legend text')].map(n=>n.textContent)).toEqual(['West','North']);
    }
    draw(rows.filter(row=>row.region==='East'));
    expect(el.querySelector('.vzf-frame-keys, .vzf-line-legend')).toBeNull();
    expect(el.querySelectorAll('.vzf-line-series')).toHaveLength(stacked ? 2 : 1);
  } finally { handle.unmount(); store.dispose(); }
});
