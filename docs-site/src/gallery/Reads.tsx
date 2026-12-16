/** The strip under every example: what the agent reads now, and what just changed. */
import { useRef } from 'react';
import { CHANGING, type Told } from './reads.ts';

function Says({ says, changing }: { says: string; changing: boolean }) {
  const before = useRef({ says, was: '' });
  if (before.current.says !== says) before.current = { says, was: before.current.says };
  const { was } = before.current;
  return (
    <dd key={says} className={[was && 'is-new', changing && 'is-changing'].filter(Boolean).join(' ') || undefined} title={changing ? says : undefined}>
      <span>{says}</span>
      {was && <s>{was}</s>}
    </dd>
  );
}

export function Reads({ told, data }: { told: readonly Told[]; data: () => unknown }) {
  return (
    <section className="reads" aria-label="What the agent reads">
      <p className="reads-head"><i aria-hidden="true" /> What the agent reads</p>
      <div className="reads-sets">
        {told.map(({ key, title, lines }) => (
          <div key={key}>
            <h4>{title}</h4>
            <dl>
              {lines.map(({ key, name, says }) => (
                <div key={key}>
                  <dt>{name}</dt>
                  <Says says={says} changing={CHANGING.includes(key)} />
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
      <details>
        <summary>As data</summary>
        <pre tabIndex={0}>{JSON.stringify(data(), null, 1)}</pre>
      </details>
    </section>
  );
}
