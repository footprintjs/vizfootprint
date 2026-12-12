import { LINGER_MS } from 'vizfootprint-ui/pointer';
import { barLabel, location, unspecified } from './picture.mjs';

// One visual hint across the two projections. Never emit a gesture or update
// either selection. No coordinates, HTML or selectors arrive from the model.
export function linkLocations(root, rows) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let timer;
  const bars = () => [...root.querySelectorAll('.plot .vzf-barrect')];
  const regions = () => [...root.querySelectorAll('.geo-plot [data-region]')];
  function clear() {
    clearTimeout(timer);
    for (const el of root.querySelectorAll('[data-education-cue]')) el.removeAttribute('data-education-cue');
    const summary = root.querySelector('.geo-hint');
    if (summary) summary.textContent = '';
  }
  function show(key, agent = false, region) {
    clear();
    const area = location(key);
    const row = rows.find(row => row.category === key);
    if (!area || !row) return;
    // The bar must still report this exact category and count, even after a reorder.
    const matches = bars().filter(rect => rect.getAttribute('aria-label') === 'select ' + key + ' (' + row.count + ')');
    if (matches.length !== 1) return;
    const kind = agent ? 'guide' : 'viewer';
    matches[0].setAttribute('data-education-cue', kind);
    // Cosmetic pairing only. The guide has already landed on the native mark.
    const shapes = regions().filter(shape => shape.dataset.region === (agent ? region : area));
    if (area !== unspecified && shapes.length === 1) shapes[0].setAttribute('data-education-cue', kind);
    const summary = root.querySelector('.geo-hint');
    if (summary) summary.textContent = (area === unspecified ? 'No emirate specified' : area) + ' · ' + row.count;
    if (agent) timer = setTimeout(clear, LINGER_MS);
  }
  function mark(el) {
    if (!(el instanceof Element) || !root.contains(el)) return;
    const shape = el.closest('.geo-plot [data-region]');
    if (shape) return barLabel(shape.dataset.region);
    const bar = el.closest('.plot .vzf-bar g')?.querySelector('.vzf-barrect');
    if (bar) return rows.find(row => bar.getAttribute('aria-label') === 'select ' + row.category + ' (' + row.count + ')')?.category;
  }
  function enter(event) {
    const key = mark(event.target);
    if (key) show(key);
  }
  function leave(event) {
    if (mark(event.target) && !mark(event.relatedTarget)) clear();
  }
  for (const name of ['pointerover','focusin']) root.addEventListener(name, enter, { signal });
  for (const name of ['pointerout','focusout']) root.addEventListener(name, leave, { signal });
  for (const name of ['scroll','resize']) window.addEventListener(name, clear, { capture: true, signal });
  return { point: (key, region) => show(key, true, region), clear, dispose() { lifetime.abort(); clear(); } };
}
