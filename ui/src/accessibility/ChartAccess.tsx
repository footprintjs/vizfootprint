import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { numberText } from '../primitives/amount.js';
import type { ChartAccessSource, ChartAccessSnapshot } from './source.js';
import { announceChange } from './updates.js';

function Updates({ value, owner }: { value: ChartAccessSnapshot | undefined; owner: ChartAccessSource }) {
  const previous = useRef({ owner, value });
  const hadChart = useRef(!!value);
  const [live, setLive] = useState({ owner, value, message: '' });
  useEffect(() => {
    const before = previous.current;
    if (owner !== before.owner || !hadChart.current) {
      hadChart.current = !!value;
      previous.current = { owner, value };
      return;
    }
    if (value === before.value) return;
    const id = setTimeout(() => {
      previous.current = { owner, value };
      const message = !value ? 'Chart unavailable.' : before.value
        ? announceChange(before.value, value)
        : value.title + '. ' + value.summary;
      setLive({ owner, value, message });
    }, 500);
    return () => clearTimeout(id);
  }, [owner, value]);
  return <span role="status" aria-live="polite" aria-atomic="true"
    className="vzf-live-region">
    {live.owner === owner && live.value === value ? live.message : ''}
  </span>;
}

/** Mount beside a chart. Updating the text never moves the reader's focus. */
export function ChartAccess({ access, announce = false }: { access: ChartAccessSource; announce?: boolean }) {
  const id = useId();
  // A React snapshot may be read repeatedly during a render. Measure only on
  // subscription and changes, outside render, so parent redraws never force layout.
  const store = useMemo(() => {
    let current: ChartAccessSnapshot | undefined;
    return {
      read: () => current,
      subscribe(notify: () => void) {
        const update = () => {
          current = access.read();
          notify();
        };
        const stop = access.subscribe(update);
        update();
        return stop;
      },
    };
  }, [access]);
  const value = useSyncExternalStore(store.subscribe, store.read, () => undefined);
  return <>
    <Description id={id} value={value} />
    {announce && <Updates owner={access} value={value} />}
  </>;
}

function Description({ id, value }: { id: string; value: ChartAccessSnapshot | undefined }) {
  // During an asynchronous redraw keep the keyboard stop, never the old cells.
  const [focused, setFocused] = useState(false);
  const rows = value?.rows;
  return <section aria-labelledby={id} style={{ overflowWrap: 'anywhere' }}>
    <strong id={id}>{value ? value.title : 'Chart unavailable.'}</strong>
    {value && <p>{value.summary}</p>}
    {rows || focused ? <details>
      <summary onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
        {rows ? 'View data table' : 'Data table unavailable.'}
      </summary>
      {rows && <table style={{ textAlign: 'start' }}>
        <caption>{value.title} · measured marks</caption>
        <thead><tr><th scope="col">Mark</th><th scope="col">Value ({value.unit})</th><th scope="col">Selection</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.label}>
          <th scope="row">{row.label}</th><td>{numberText(row.measure)}</td><td>{row.outline}</td>
        </tr>)}</tbody>
      </table>}
    </details> : value && <p>Measured values unavailable.</p>}
  </section>;
}
