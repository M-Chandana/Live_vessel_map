import Explain from '../components/Explain.jsx';
import Icon from '../components/Icon.jsx';
import { typeTitle } from '../faults/groups.js';
import { hasRealSilences, isScored } from '../faults/scores.js';
import { NO_SCORE, REAL_SILENCES, SCORES } from '../text/explain.js';
import { countText } from '../text/words.js';

// How good the data is, and how good the checks are. `rows` is the answer of splitRows().
export default function Quality({ rows, scores }) {
  return (
    <>
      <dl className="totals">
        <div><dt>Rows loaded</dt><dd>{countText(rows.loaded)}</dd></div>
        <div><dt>Used</dt><dd>{countText(rows.used)}</dd></div>
        <div><dt>Marked, none deleted</dt><dd>{countText(rows.marked)}</dd></div>
      </dl>
      <div className="rows-bar" aria-hidden="true">
        {rows.used > 0 && <span className="rows-used" style={{ flexGrow: rows.used }} />}
        {rows.marked > 0 && <span className="rows-marked" style={{ flexGrow: rows.marked }} />}
      </div>
      {isScored(scores) ? <Scores scores={scores} /> : <p className="note">{NO_SCORE}</p>}
    </>
  );
}

function Scores({ scores }) {
  const explanation = hasRealSilences(scores) ? [...SCORES, REAL_SILENCES] : SCORES;
  return (
    <table className="scores">
      <thead>
        <tr>
          <th scope="col">Planted in the demo <Explain title="Planted faults" text={explanation} /></th>
          <th scope="col">Caught</th>
          <th scope="col">By mistake</th>
        </tr>
      </thead>
      <tbody>
        {scores.map(({ type, planted, caught, missed, markedByMistake }) => (
          <tr key={type}>
            <th scope="row">{typeTitle(type)}</th>
            <td>{planted > 0 && missed === 0 && <Icon name="check" />}{countText(caught)} of {countText(planted)}</td>
            <td>{countText(markedByMistake)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
