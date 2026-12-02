import { expect, it, vi } from 'vitest';
import { orderedActsPart } from './orderedActs.js';

it('routes only an exact acts projection and refuses unreadable or ambiguous requests', () => {
  const session = {};
  const reader = {page:vi.fn(() => '{"status":"ready"}')};
  const context = {historyDeliveryId:crypto.randomUUID()};
  const read = (args, ctx = context) => orderedActsPart(session,reader,args,ctx);
  for (const ordinary of [{}, {of:'views'}, {of:['views']}]) expect(read(ordinary)).toBeUndefined();
  const array = ['acts'];
  array.extra = 'unused';
  const noIndex = [];
  noIndex.length = 1;
  noIndex.other = 'acts';
  const hidden = ['acts'];
  const listWithGetter = [];
  Object.defineProperty(listWithGetter,'0',{get:() => {throw Error('getter executed');}});
  const disappearing = new Proxy(hidden,{getOwnPropertyDescriptor:(target,key) =>
    key === '0' ? undefined : Reflect.getOwnPropertyDescriptor(target,key)});
  const matchedWithAccessor = ['acts'];
  Object.defineProperty(matchedWithAccessor, '1', { get() { throw Error('getter executed'); } });
  const matchedWithThrowingKeys = new Proxy({ of: ['acts'] }, {
    ownKeys() { throw Error('keys unavailable after recognizing acts'); },
  });
  const malformed = [Object.create(Date.prototype), {of:array}, {of:noIndex}, {of:listWithGetter},
    {of:disappearing}, {of:matchedWithAccessor}, matchedWithThrowingKeys, new Proxy({},{getPrototypeOf:() => {throw Error('uninspectable');}})];
  for (const args of malformed) expect(read(args)).toEqual({status:'unavailable'});
  expect(read({of:['acts']},{historyDeliveryId:'short'})).toEqual({status:'unavailable'});
  expect(reader.page).not.toHaveBeenCalled();
  expect(read(Object.assign(Object.create(null),{of:['acts']}))).toEqual({status:'ready'});
  expect(reader.page).toHaveBeenCalledWith(context.historyDeliveryId,session);
});
