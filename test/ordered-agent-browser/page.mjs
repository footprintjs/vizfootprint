import { makeDashboardDef } from 'fixture-dashboard';
import { openFixture } from './host.mjs';

const fixture = await openFixture(makeDashboardDef, localStorage);
const surface = document.querySelector('main');
surface.dataset.boot = crypto.randomUUID();
surface.dataset.restored = String(fixture.restored);
surface.dataset.count = String(fixture.length());
surface.dataset.menu = fixture.menu;
const output = document.querySelector('output');
async function post(path, value) {
  const response = await fetch(location.pathname + '/' + path, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(value)});
  if (!response.ok) throw Error('Receiver refused ' + path + ' (' + response.status + ')');
  return response.json();
}
async function deliver() {
  const id = fixture.offer();
  const command = await post('offer', {id});
  const body = await fixture.read(command, id);
  const reply = await post('page', {id, body});
  const before = fixture.position();
  if (reply.accepted === id && fixture.acknowledge(id) !== 'accepted') throw Error('Acknowledgment refused');
  const after = fixture.position();
  await post('observed', {id, before, after, boot:surface.dataset.boot, count:fixture.length()});
  return 'read';
}
for (const button of document.querySelectorAll('button')) {
  button.addEventListener('click', async () => {
    try {
      output.value = button.value === 'read' ? await deliver() : await fixture.perform(button.value);
      surface.dataset.count = String(fixture.length());
      surface.dataset.turn = String(Number(surface.dataset.turn || 0) + 1);
    } catch (error) {output.value = 'Error: ' + error.message; surface.dataset.error = output.value;}
  });
}
window.addEventListener('pagehide', () => fixture.dispose(), {once:true});
surface.dataset.ready = 'true';
