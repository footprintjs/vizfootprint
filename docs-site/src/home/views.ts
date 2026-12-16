/** The view switch and the theme switch. Both remember the choice on this device only. */
import { VIEWS, type ViewKey } from './copy.ts';

const VIEW_KEY = 'vizfootprint-view';
/** Starlight's own key, so the home page and the docs always agree. */
const THEME_KEY = 'starlight-theme';

function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* The choice just lasts for this visit. */
  }
}

function showView(view: ViewKey) {
  document.querySelectorAll<HTMLElement>('[data-say]').forEach((el) => {
    el.textContent = (JSON.parse(el.dataset.say!) as Record<ViewKey, string>)[view];
  });
  document.querySelectorAll<HTMLElement>('[data-view]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.view === view));
  });
}

export function startSwitches() {
  const saved = stored(VIEW_KEY);
  if (VIEWS.some(({ key }) => key === saved)) showView(saved as ViewKey);
  document.addEventListener('click', (event) => {
    const el = event.target as HTMLElement;
    const view = el.closest<HTMLElement>('[data-view]')?.dataset.view as ViewKey | undefined;
    if (view) {
      showView(view);
      store(VIEW_KEY, view);
    }
    if (el.closest('[data-theme-switch]')) {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      store(THEME_KEY, next);
    }
  });
}
