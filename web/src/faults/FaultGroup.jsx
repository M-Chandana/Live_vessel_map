import { useState } from 'react';
import Mark from '../components/Mark.jsx';
import { mapLink } from '../text/links.js';
import { clockText, dateText } from '../text/time.js';
import { countText, nameText } from '../text/words.js';

const SHORT_LIST = 5;

// One type of fault: what it means, and every place where it was found.
export default function FaultGroup({ type, mark, title, about, faults }) {
  // The type without a score starts closed. The others start with their first few entries.
  const [showAll, setShowAll] = useState(false);
  const shortLength = type === 'stoppedReporting' ? 0 : SHORT_LIST;
  const shown = showAll ? faults : faults.slice(0, shortLength);

  return (
    <article className="group" id={type} aria-labelledby={`${type}-title`}>
      <div className="group-about">
        <h3 id={`${type}-title`}><Mark type={mark} />{title}</h3>
        <p>{countText(faults.length)} {faults.length === 1 ? 'entry' : 'entries'}</p>
        <p className="note">{about}</p>
      </div>
      <div>
        {faults.length === 0 && <p className="note">None found.</p>}
        {shown.length > 0 && <ul className="faults">{shown.map((fault) => <Fault key={fault.id} fault={fault} />)}</ul>}
        {faults.length > shortLength && (
          <button type="button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
            {showAll ? 'Show fewer' : `Show all ${countText(faults.length)}`}
          </button>
        )}
      </div>
    </article>
  );
}

function Fault({ fault }) {
  return (
    <li>
      <div>
        <strong>{nameText(fault.name)}</strong> <small>{fault.mmsi}</small>
        {fault.planted === true && <span className="tag">Planted</span>}
        <p>{fault.explanation}</p>
        <p><small>{timeSpan(fault)}</small></p>
      </div>
      <a href={mapLink(fault)}>Open this vessel<span className="hidden">: {nameText(fault.name)}</span></a>
    </li>
  );
}

function timeSpan({ type, from, to }) {
  const moment = (time) => `${dateText(time)}, ${clockText(time)}`;
  if (to === null) return `${moment(from)} UTC, until the data stops`;
  const end = dateText(from) === dateText(to) ? clockText(to) : moment(to);
  const span = from === to ? `${moment(from)} UTC` : `${moment(from)} to ${end} UTC`;
  return type === 'wrongTimeZone' ? `Times as the vessel reported them: ${span}` : span;
}
