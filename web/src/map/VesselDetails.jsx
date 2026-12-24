import { clockText, dateText } from '../text/time.js';
import { degreesText, exactAgeText, nameText, reasonDetails, speedText, STATUS_TEXT, vesselTypeText } from '../text/words.js';

// `entry` is a vessel, an entry of notShown, or undefined when the data has no such vessel.
export default function VesselDetails({ mmsi, entry, onClose }) {
  return (
    <section className="details" aria-label="Selected vessel">
      <header>
        <h2>{entry ? nameText(entry.name) : `Vessel ${mmsi}`}</h2>
        <button type="button" onClick={onClose}>Close</button>
      </header>
      {!entry && <p>This vessel is not in the data.</p>}
      {entry?.reason && <p className="warning">{reasonDetails(entry.reason)}</p>}
      {entry?.status === 'outOfDate' && (
        <p className="warning">
          <strong>Out of date.</strong> No report for {exactAgeText(entry.ageSeconds)}. The map shows where it last was, not where it is.
        </p>
      )}
      {entry && <Facts entry={entry} />}
    </section>
  );
}

function Facts({ entry }) {
  const facts = [['Number (MMSI)', entry.mmsi]];
  if (entry.reason) {
    facts.push(['Status', STATUS_TEXT.notShown]);
  } else {
    facts.push(
      ['Type', vesselTypeText(entry.vesselType)],
      ['Status', STATUS_TEXT[entry.status]],
      ['Time reported', `${clockText(entry.reportedAt)} UTC, ${dateText(entry.reportedAt)}`],
      ['Age', exactAgeText(entry.ageSeconds)],
      ['Speed', speedText(entry.speed)],
      ['Course', degreesText(entry.course)],
      ['Heading', degreesText(entry.heading)],
    );
  }
  return (
    <dl>
      {facts.map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
      ))}
    </dl>
  );
}
