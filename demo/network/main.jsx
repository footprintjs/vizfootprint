import React from 'react';
import { createRoot } from 'react-dom/client';
import './page.css';
import { mountCanvas } from './canvas.mjs';
import { mountD3 } from './d3.mjs';
import { createHost } from './host.mjs';
import { ReactNetwork } from './React.jsx';

const ask = new URLSearchParams(location.search);
const settings = { numbers: ask.get('keys') === 'numbers', includeValues: ask.get('names') !== 'hidden' };

const tools = {
  React: (parent, host, options) => createRoot(parent).render(<ReactNetwork host={host} {...options} />),
  D3: mountD3,
  Canvas: mountCanvas,
};

/** One card: the drawing, what is said, what is not drawn, and the steps that were recorded. */
function card([tool, mount]) {
  const host = createHost(settings);
  const [section, title, drawing, status, notes, steps] = ['section', 'h2', 'div', 'p', 'p', 'ol'].map(tag => document.createElement(tag));
  title.textContent = tool;
  drawing.className = 'drawing';
  status.setAttribute('role', 'status');
  notes.textContent = host.notes().join(' ');
  notes.className = 'notes';
  steps.setAttribute('aria-label', `Steps recorded in ${tool}`);
  section.append(title, drawing, status, notes, steps);
  document.querySelector('main').append(section);

  const heard = [];
  mount(drawing, host, { label: `What goes into what, drawn with ${tool}`, say: words => { heard.push(words); status.textContent = words; } });
  host.subscribe(() => steps.replaceChildren(...host.session.log.records.map(({ cause }) => Object.assign(document.createElement('li'), { textContent: cause.intent }))));
  return [tool, { host, heard }];
}

const drawings = Object.fromEntries(Object.entries(tools).map(card));
document.querySelector('#drag').addEventListener('change', ({ target }) => { for (const { host } of Object.values(drawings)) host.setMode(target.value); });
window.drawings = drawings; // for the test beside this file, and for a look in the console
