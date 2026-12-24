import { memo, useMemo, useState } from 'react';
import { countText, nameText, STATUS_TEXT } from '../text/words.js';
import { countRows, filterRows, vesselRows } from './vesselRows.js';

const FILTERS = [['current', STATUS_TEXT.current], ['outOfDate', STATUS_TEXT.outOfDate], ['notShown', STATUS_TEXT.notShown], ['all', 'All']];

// The counts, which also filter the list, the search box and the list itself.
export default function VesselList({ vessels, notShown, selected, onSelect }) {
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const rows = useMemo(() => vesselRows(vessels, notShown), [vessels, notShown]);
  const counts = useMemo(() => countRows(rows), [rows]);
  const found = filterRows(rows, { status, search });

  return (
    <section className="vessels" aria-label="Vessels">
      <div className="counts" role="group" aria-label="Show in the list">
        {FILTERS.map(([value, label]) => (
          <button key={value} type="button" className={`count count-${value}`} aria-pressed={status === value} onClick={() => setStatus(value)}>
            <strong>{countText(counts[value])}</strong> {label}
          </button>
        ))}
      </div>
      <input
        type="search"
        className="search"
        aria-label="Search by name or number"
        placeholder="Search by name or number"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {found.length === 0 && <p className="empty">{rows.length === 0 ? 'No vessels yet.' : 'No vessel matches.'}</p>}
      <ul className="rows">
        {found.map((row) => (
          <VesselRow key={row.mmsi} {...row} selected={row.mmsi === selected} onSelect={onSelect} />
        ))}
      </ul>
    </section>
  );
}

// Memoised: each second only the few rows whose text changed are drawn again.
const VesselRow = memo(function VesselRow({ mmsi, name, status, note, selected, onSelect }) {
  return (
    <li>
      <button type="button" className="row" aria-pressed={selected} onClick={() => onSelect(mmsi)}>
        <span className={`dot dot-${status}`} aria-hidden="true" />
        <span className="row-name">{nameText(name)}</span>
        <span className="row-number">{mmsi}</span>
        <span className="row-status">{STATUS_TEXT[status]}, {note}</span>
      </button>
    </li>
  );
});
