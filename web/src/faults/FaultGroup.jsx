import { useId, useState } from 'react';
import { mapLink } from '../text/links.js';
import { clockText, dateText } from '../text/time.js';
import { countText, nameText } from '../text/words.js';

const SHORT_LIST = 5;

export default function FaultGroup({ type, title, about, faults }) {
  const id = useId();
  // The unscored group starts closed. The others start with their first few entries.
  const [showAll, setShowAll] = useState(false);
  const shortLength = type === 'stoppedReporting' ? 0 : SHORT_LIST;
  const shown = showAll ? faults : faults.slice(0, shortLength);

  return (
    <article className="group" aria-labelledby={id}>
      <h3 id={id}>{title} <span className="group-count">{countText(faults.length)} {faults.length === 1 ? 'entry' : 'entries'}</span></h3>
      <p>{about}</p>
      {faults.length === 0 && <p className="none">None found.</p>}
      <ul className="faults">{shown.map((fault) => <Fault key={fault.id} fault={fault} />)}</ul>
      {faults.length > shortLength && (
        <button type="button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show fewer' : `Show all ${countText(faults.length)}`}
        </button>
      )}
    </article>
  );
}

function Fault({ fault }) {
  return (
    <li>
      <div>
        <strong>{nameText(fault.name)}</strong> <span className="fault-number">{fault.mmsi}</span>
        {fault.planted === true && <span className="tag">Planted</span>}
        <p>{fault.explanation}</p>
        <p className="fault-time">{timeSpan(fault)}</p>
      </div>
      <a href={mapLink(fault)}>Show on map<span className="hidden">: {nameText(fault.name)}</span></a>
    </li>
  );
}

function timeSpan({ type, from, to }) {
  const start = `${dateText(from)}, ${clockText(from)}`;
  if (to === null) return `${start} UTC, until the data stops`;
  const span = from === to ? `${start} UTC` : `${start} to ${clockText(to)} UTC`;
  return type === 'wrongTimeZone' ? `Times as the vessel reported them: ${span}` : span;
}
