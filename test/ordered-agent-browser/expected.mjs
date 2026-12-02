import assert from 'node:assert/strict';

export function verifyPage(page) {
  assert.equal(page.status,'ready');
  assert.equal(page.boundary,'done');
  assert.deepEqual(page.acts.map(row => [row.id,row.kind,row.by,row.viewId,row.field,row.value]), [
    ['s1','filter','user','scatter','price',[60,120]],
    ['s2','clear','user','scatter','price',null],
    ['s3','select','user','bar','category','Casual'],
    ['s4','reencode','user','encoding:scatter','x','rating'],
    ['s5','select','agent','bar','category','Formal'],
  ]);
  for (const row of page.acts) {
    assert.equal(row.at,row.id);
    assert.deepEqual(Object.keys(row).sort(), ['id','at','kind','by','computedBy','viewId','field','value'].sort());
  }
}
