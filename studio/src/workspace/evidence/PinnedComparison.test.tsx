// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PinnedComparison, appendFinding, WorkspaceArticle, type WorkspaceFigure, type ResolveFigure } from './index.js';

afterEach(cleanup);
const pin = (sheetId: string) => ({ sheetId, chartId:'counts', revision:'r', sourceVersion:'jan', commitId:'1' });
const pins = [pin('Orders'), pin('Returns')] as const;
const resolve: ResolveFigure = citation => ({
  citation, label: citation.sheetId, phrase: citation.sheetId + ' east', value: 4,
  measure: 'Total', unit: 'items', period: 'January', filters: citation.sheetId === 'Returns' ? '' : 'East',
  render: (on: boolean) => <div data-testid={citation.sheetId}>{on ? 'bright' : 'idle'}</div>,
});
const save = () => screen.getByRole('button', { name: 'Save comparison to Story' });
const lit = () => screen.queryAllByText('bright').length;
const phrase = () => screen.getByRole('button',{ name: 'Orders east' });

it('links an explicit pair transiently and hands one immutable ordered pair to Story only on request', () => {
  const onSave = vi.fn();
  const {unmount} = render(<PinnedComparison citations={pins} resolve={resolve} relation="East" onSave={onSave}/>);
  expect(lit()).toBe(0);
  fireEvent.pointerEnter(phrase());
  expect(lit()).toBe(2);
  fireEvent.pointerLeave(phrase());
  expect(lit()).toBe(0);
  act(()=>phrase().focus());
  expect(lit()).toBe(2);
  fireEvent.keyDown(phrase(), {key:'Escape'});
  expect(lit()).toBe(0);
  fireEvent.click(phrase());
  fireEvent.keyDown(phrase(), {key:'Tab'});
  expect(lit()).toBe(2);
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.click(save());
  const pair = onSave.mock.calls[0]![0];
  expect(pair).toEqual(pins);
  expect(Object.isFrozen(pair) && Object.isFrozen(pair[0])).toBe(true);
  unmount();
  render(<WorkspaceArticle slides={appendFinding([], {id:'a', text:'Orders east and Returns east', citations:pair})} resolve={resolve}/>);
  expect(screen.getAllByRole('figure')).toHaveLength(2);
  act(()=>phrase().focus());
  expect(lit()).toBe(1);
});

it('keeps independent sheets separate without an explicit link, clears stale focus and supports read-only', () => {
  const {rerender} = render(<PinnedComparison citations={pins} resolve={resolve}/>);
  fireEvent.pointerEnter(phrase());
  expect(lit()).toBe(1);
  fireEvent.pointerCancel(phrase());
  expect(lit()).toBe(0);
  expect(screen.getByText(/Filters not recorded/)).toBeTruthy();
  fireEvent.pointerEnter(phrase());
  expect(screen.queryByText('Save comparison to Story')).toBeNull();
  rerender(<PinnedComparison citations={[pins[1], pins[0]]} resolve={resolve} onSave={vi.fn()} saving/>);
  expect(lit()).toBe(0);
  expect((save() as HTMLButtonElement).disabled).toBe(true);
});

it('withholds a duplicate, missing or revoked pair including its label', () => {
  const onSave = vi.fn();
  const props = { relation:'protected', onSave, resolve };
  const {rerender} = render(<PinnedComparison {...props} citations={[pins[0],pins[0]]}/>);
  const refused = () => {
    expect(screen.queryByText('protected')).toBeNull();
    expect(screen.queryByRole('figure')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('status')).toBeTruthy();
  };
  refused();
  rerender(<PinnedComparison {...props} citations={pins} resolve={()=>undefined}/>);
  refused();
  const grant = new AbortController();
  rerender(<PinnedComparison {...props} citations={pins}
    resolve={c=>({...resolve(c)!, signal: grant.signal})}/>);
  expect(screen.getByText('protected')).toBeTruthy();
  act(()=>grant.abort());
  refused();
  expect(onSave).not.toHaveBeenCalled();
});

it('rechecks both sources on save including loss of an earlier grant during the last read', () => {
  const grant = new AbortController();
  let changed = false;
  const read: ResolveFigure = c => {
    if(changed && c.sheetId==='Returns') grant.abort();
    return {...resolve(c)!,signal:c.sheetId==='Orders'?grant.signal:undefined};
  };
  const onSave = vi.fn();
  render(<PinnedComparison citations={pins} resolve={read} onSave={onSave}/>);
  changed = true;
  fireEvent.click(save());
  expect(onSave).not.toHaveBeenCalled();
  expect(screen.getByRole('status')).toBeTruthy();
});

it('refuses a changed measure or unavailable lookup between paint and save', () => {
  let entry: WorkspaceFigure | undefined = resolve(pins[0]);
  const read: ResolveFigure = c => c.sheetId==='Orders'?entry:resolve(c);
  const onSave = vi.fn();
  const {rerender} = render(<PinnedComparison citations={pins} resolve={read} onSave={onSave}/>);
  entry = {...entry!, value:6};
  fireEvent.click(save());
  expect(screen.getByRole('status')).toBeTruthy();
  rerender(<PinnedComparison citations={[pins[1],pins[0]]} resolve={read} onSave={onSave}/>);
  entry = undefined;
  fireEvent.click(save());
  expect(screen.getByRole('status')).toBeTruthy();
  expect(onSave).not.toHaveBeenCalled();
});

it('retires both pictures on synchronous or child failure', () => {
  const fail = (): never => { throw new Error('hidden'); };
  const Bad = fail;
  const errors = vi.spyOn(console,'error').mockImplementation(()=>{});
  try {
    const {rerender} = render(<PinnedComparison citations={pins} resolve={c=>({...resolve(c)!,render:fail})}/>);
    expect(screen.getByRole('status')).toBeTruthy();
    rerender(<PinnedComparison citations={[pins[1],pins[0]]} resolve={c=>({...resolve(c)!,render:()=> <Bad/>})}/>);
    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.queryByRole('figure')).toBeNull();
  } finally { errors.mockRestore(); }
});

it.each(['hover', 'focus'])('retires a lost source on %s even without an abort event or a host render', method => {
  let allowed = true;
  const read: ResolveFigure = c => allowed || c.sheetId==='Orders' ? resolve(c) : undefined;
  render(<PinnedComparison citations={pins} resolve={read} relation="private pair" onSave={vi.fn()}/>);
  expect(screen.getAllByRole('figure')).toHaveLength(2);
  allowed = false;
  if (method==='hover') fireEvent.pointerEnter(phrase());
  else act(()=>phrase().focus());
  expect(screen.queryByRole('figure')).toBeNull();
  expect(screen.queryByText('private pair')).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.getByRole('status')).toBeTruthy();
});

it('describes the actual target and exposes temporary phrase emphasis', () => {
  const { rerender } = render(<PinnedComparison citations={pins} resolve={resolve}/>);
  expect(phrase().getAttribute('aria-description')).toBe('Highlights the cited marks in Orders');
  expect(phrase().getAttribute('aria-pressed')).toBe('false');
  act(() => phrase().focus());
  expect(phrase().getAttribute('aria-pressed')).toBe('true');
  rerender(<PinnedComparison citations={pins} resolve={resolve} relation="East"/>);
  expect(phrase().getAttribute('aria-description')).toBe('Highlights the cited marks in Orders and Returns');
  expect(phrase().getAttribute('aria-pressed')).toBe('false');
  fireEvent.pointerEnter(phrase());
  expect(phrase().getAttribute('aria-pressed')).toBe('true');
  expect(lit()).toBe(2);
  fireEvent.pointerCancel(phrase());
  expect(phrase().getAttribute('aria-pressed')).toBe('false');
});
