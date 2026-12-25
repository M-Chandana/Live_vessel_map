import Icon from '../components/Icon.jsx';
import { NO_SCORE, REAL_SILENCES } from '../text/explain.js';
import { countText } from '../text/words.js';
import { typeTitle } from './groups.js';
import { hasRealSilences, isScored } from './scores.js';

const COLUMNS = [
  { title: 'Planted', meaning: 'put in on purpose' },
  { title: 'Caught', meaning: 'planted, and found' },
  { title: 'Missed', meaning: 'planted, not found' },
  { title: 'Marked by mistake', meaning: 'found, but not planted' },
];

const COUNTED_IN = { rows: 'rows', gaps: 'silences', vessels: 'vessels' }; // The API's word, and ours.

const ABOUT = 'Faults were planted in the demo file on purpose, to test the checks. This table counts only the '
  + 'demo file. The list below covers everything that is loaded, so another file can add faults to it, or fill a silence.';

// How many of the planted faults the checks caught, and what they marked by mistake.
export default function ScoreTable({ scores }) {
  return (
    <section aria-labelledby="results">
      <h2 id="results">How well the checks work</h2>
      {isScored(scores) ? <Scores scores={scores} /> : <p>{NO_SCORE}</p>}
    </section>
  );
}

function Scores({ scores }) {
  return (
    <>
      <p>{ABOUT}</p>
      <div className="table-box">
        <table>
          <thead>
            <tr>
              <th scope="col">Fault</th>
              {COLUMNS.map(({ title, meaning }) => <th key={title} scope="col">{title} <small>{meaning}</small></th>)}
            </tr>
          </thead>
          <tbody>
            {scores.map(({ type, countedIn, planted, caught, missed, markedByMistake }) => (
              <tr key={type}>
                <th scope="row">{typeTitle(type)} <small>counted in {COUNTED_IN[countedIn]}</small></th>
                <td>{countText(planted)}</td>
                <td>{planted > 0 && missed === 0 && <Icon name="check" />}{countText(caught)}</td>
                <td>{countText(missed)}</td>
                <td>{countText(markedByMistake)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hasRealSilences(scores) && <p className="note">{REAL_SILENCES}</p>}
    </>
  );
}
