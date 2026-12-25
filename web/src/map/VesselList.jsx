import '../styles/vessel-list.css';
import { memo, useMemo, useState } from 'react';
import Mark from '../components/Mark.jsx';
import { countText, nameText } from '../text/words.js';
import { filterRows, vesselRows } from './vesselRows.js';

// The places where the keyboard can go on.
const TITLE_ID = 'vessels-title';
const rowId = (mmsi) => `vessel-${mmsi}`;

// All vessels as text. `kind` is the tile that is pressed above the map. While one vessel is open,
// the list is hidden but keeps its search and its place.
export default function VesselList({ vessels, notShown, kind, hidden, onKind, onSelect }) {
  const [search, setSearch] = useState('');
  const rows = useMemo(() => vesselRows(vessels, notShown), [vessels, notShown]);
  const found = filterRows(rows, { kind, search });

  // The button goes away when it is pressed, so the keyboard goes on from the title.
  function showAll() {
    onKind('all');
    document.getElementById(TITLE_ID).focus();
  }

  return (
    <section className="vessels" aria-label="Vessels" hidden={hidden}>
      <header>
        <h2 id={TITLE_ID} tabIndex={-1}>{titleOf(found.length, rows.length)}</h2>
        {kind !== 'all' && <button type="button" onClick={showAll}>Show all</button>}
      </header>
      <input
        type="search"
        className="search"
        aria-label="Search by name or number"
        placeholder="Search by name or number"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <p className="list-head" aria-hidden="true"><span>Name and number</span><span>Status</span><span>Last report</span></p>
      {found.length === 0 && <p className="empty">{rows.length === 0 ? 'No vessels yet.' : 'No vessel matches.'}</p>}
      <ul className="rows">
        {found.map((row) => <VesselRow key={row.mmsi} {...row} onSelect={onSelect} />)}
      </ul>
    </section>
  );
}

function titleOf(found, all) {
  if (all === 0) return 'Vessels';
  return found === all ? `All ${countText(all)} vessels` : `${countText(found)} of ${countText(all)} vessels`;
}

// Moves the keyboard to the row of a vessel, or to the title when the search or a tile hides that row.
export function focusRow(mmsi) {
  (document.getElementById(rowId(mmsi)) ?? document.getElementById(TITLE_ID)).focus();
}

// Memoised: each second only the few rows whose text changed are drawn again.
const VesselRow = memo(function VesselRow({ mmsi, name, mark, label, note, onSelect }) {
  return (
    <li>
      <button type="button" id={rowId(mmsi)} className="row" onClick={() => onSelect(mmsi)}>
        <span className="row-vessel"><strong>{nameText(name)}</strong> <span>{mmsi}</span></span>
        <span className="row-status"><Mark type={mark} />{label}</span>
        <span className="row-note">{note}</span>
      </button>
    </li>
  );
});
