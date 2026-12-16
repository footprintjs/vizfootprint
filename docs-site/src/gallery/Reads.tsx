/** The strip under every example: what the agent reads now, and what just changed. */
import { useRef } from 'react';
import type { Told } from './reads.ts';

function Says({ says }: { says: string }) {
  const before = useRef({ says, was: '' });
  if (before.current.says !== says) before.current = { says, was: before.current.says };
  const { was } = before.current;
  return (
    <dd key={says} className={was ? 'is-new' : undefined}>
      {says}
      {was && <s>{was}</s>}
    </dd>
  );
}

export function Reads({ told, data }: { told: readonly Told[]; data: () => unknown }) {
  return (
    <section className="reads" aria-label="What the agent reads">
      <p className="reads-head"><i aria-hidden="true" /> What the agent reads</p>
      {told.length === 0 && <p className="reads-none">Nothing yet. This block has no chart to describe until you use it.</p>}
      <div className="reads-sets">
        {told.map(({ key, title, lines }) => (
          <div key={key}>
            <h4>{title}</h4>
            <dl>
              {lines.map(({ key, name, says }) => (
                <div key={key}>
                  <dt>{name}</dt>
                  <Says says={says} />
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
      {told.length > 0 && (
        <details>
          <summary>As data</summary>
          <pre tabIndex={0}>{JSON.stringify(data(), null, 1)}</pre>
        </details>
      )}
    </section>
  );
}
