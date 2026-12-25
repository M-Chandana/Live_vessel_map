import '../styles/vessel-details.css';
import { useEffect, useRef } from 'react';
import Icon from '../components/Icon.jsx';
import Mark from '../components/Mark.jsx';
import { momentText } from '../text/time.js';
import {
  compassText, degreesText, exactAgeText, kmText, markOf, markText, nameText, NOT_KNOWN, reasonDetails, speedText, vesselTypeText,
} from '../text/words.js';

const MOST_SILENCES = 3; // More than these are only counted.

// The vessel that was chosen, in place of the list. `entry` is a vessel, an entry of notShown, or
// undefined when the data has no such vessel.
export default function VesselDetails({ mmsi, entry, range, silences, silencesFailed, onClose }) {
  const back = useRef(null);

  // The list is hidden now. Someone who came from there with the keyboard goes on here.
  useEffect(() => {
    if (document.activeElement?.closest('.vessels')) back.current.focus();
  }, [mmsi]);

  return (
    <section className="details" aria-label="Selected vessel">
      <button ref={back} type="button" className="back" onClick={onClose}><Icon name="back" />Back to the list</button>
      <h2>{entry ? nameText(entry.name) : `Vessel ${mmsi}`}</h2>
      {entry ? <Status entry={entry} /> : <p>This vessel is not in the data.</p>}
      {entry && !entry.reason && <LastReport vessel={entry} range={range} />}
      {silences.length > 0 && <Silences silences={silences} range={range} />}
      {entry && silencesFailed && <p className="note">Its long silences could not be loaded, so the timeline does not show them.</p>}
    </section>
  );
}

function Status({ entry }) {
  const type = vesselTypeText(entry.vesselType);
  return (
    <>
      <p className="note">{type === NOT_KNOWN ? 'Radio number' : `${type}, radio number`} (MMSI) {entry.mmsi}</p>
      <p className="status"><Mark type={markOf(entry)} />{markText(entry)}</p>
      {entry.reason && <p className="warning">{reasonDetails(entry.reason)}</p>}
      {entry.status === 'outOfDate' && (
        <p className="warning">
          No report for {exactAgeText(entry.ageSeconds)}. The map shows where it last was, not where it is.
        </p>
      )}
    </>
  );
}

// What the vessel itself said the last time, with each value in everyday words below it.
function LastReport({ vessel: { reportedAt, ageSeconds, speed, course, heading }, range }) {
  const facts = [
    {
      label: 'Last report',
      value: `${momentText(reportedAt, range)} UTC`,
      meaning: `${exactAgeText(ageSeconds)} ago`,
    },
    {
      label: 'Speed',
      value: speedText(speed),
      meaning: speed === null ? 'it did not say' : kmText(speed),
    },
    {
      label: 'Course',
      value: degreesText(course),
      meaning: course === null ? 'where it is going' : `going ${compassText(course)}`,
    },
    {
      label: 'Heading',
      value: degreesText(heading),
      meaning: heading === null ? 'where its bow points' : `its bow points ${compassText(heading)}`,
    },
  ];
  return (
    <dl className="facts">
      {facts.map(({ label, value, meaning }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value} <small>{meaning}</small></dd>
        </div>
      ))}
    </dl>
  );
}

// These come from the whole recording, so some can be later than the time on the clock. The words
// say so, because the status above must only tell what was known at that time.
function Silences({ silences, range }) {
  const more = silences.length - MOST_SILENCES;
  return (
    <div className="silences">
      <h3>Silent for 20 minutes or more</h3>
      <ul>
        {silences.slice(0, MOST_SILENCES).map(({ id, from, to, dataStopsAt }) => (
          <li key={id}>
            {momentText(from, range)} to {momentText(to ?? dataStopsAt, range)} UTC{to ? '' : ', when the data stops'}
          </li>
        ))}
        {more > 0 && <li>and {more} more, listed in the fault report</li>}
      </ul>
      <p className="note">Striped on the timeline. This is from the whole recording, so it can be later than the time shown.</p>
    </div>
  );
}
