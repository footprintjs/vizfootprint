import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { TimeTravelBar } from '../../src/time/TimeTravelBar.js';
import { timeTravelModel } from '../../src/history/model.js';
import { VizCockpit } from '../../src/layout/VizCockpit.js';
import type { CommitView } from '../../src/adapter/types.js';

export const requests: string[] = [];
export const answers: boolean[] = [];
export const actions: string[] = [];
let accept = false;
export function allowSeek(): void { accept = true; }

const commits = ['One', 'Two', 'Three', 'Four'].map((label, i): CommitView => ({
  id: String(i + 1), parent: i ? String(i) : null, label, actor: i === 2 ? 'agent' : 'user',
  viewId: 'chart', kind: 'point', field: 'x', value: i,
} as CommitView));

export function mount(mode: 'light' | 'dark', initialCursor: string | null = '2'): void {
  function Dashboard() {
    const [cursor, seek] = useState(initialCursor);
    const model = timeTravelModel({ commits, cursor, head: '4', bookmarks: [{label: 'Review', commitId: '2', ts: 1, by: 'user', madeAt: ''}] });
    return <VizCockpit mode={mode} menu={[{ id: 'options', label: 'Options', onSelect: () => actions.push('options') }]}
      top={<TimeTravelBar model={model} viewingPast={cursor !== '4'} onSeek={async id => {
          requests.push(id);
          answers.push(accept);
          if (!accept) return { ok: false, sentence: 'Could not reach the session.' };
          seek(id);
          return { ok: true };
        }}
        onReturnToNow={() => seek('4')} onPresent={() => actions.push('present')} />} />;
  }
  createRoot(document.querySelector('main')!).render(<Dashboard />);
}
