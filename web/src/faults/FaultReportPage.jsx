import { useEffect, useState } from 'react';
import { countText } from '../text/words.js';
import FaultGroup from './FaultGroup.jsx';
import { groupFaults, typeTitle } from './groups.js';
import '../styles/fault-report.css';

async function fetchReport(signal) {
  const response = await fetch('/faults', { signal });
  const answer = await response.json().catch(() => null);
  if (!response.ok || !answer) throw new Error(answer?.error ?? `The server answered with status ${response.status}.`);
  return answer;
}

export default function FaultReportPage({ loads }) {
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchReport(controller.signal)
      .then((answer) => {
        setReport(answer);
        setError(null);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [loads]);

  return (
    <main className="report">
      <h1>Fault report</h1>
      <p className="intro">Problems found in the loaded data. Nothing was deleted: faulty rows are kept and marked.</p>
      {error && <p className="report-error" role="alert"><strong>The report could not be loaded.</strong> {error} Reload the page to try again.</p>}
      {!error && !report && <p role="status">Loading the report…</p>}
      {report && <Report report={report} />}
    </main>
  );
}

function Report({ report }) {
  return (
    <>
      <Scores scores={report.scores} />
      <section aria-labelledby="found">
        <h2 id="found">What was found</h2>
        {groupFaults(report.faults).map((group) => <FaultGroup key={group.type} {...group} />)}
      </section>
      <section aria-labelledby="limits">
        <h2 id="limits">What these checks cannot find</h2>
        <ul className="limits">{report.limits.map((limit) => <li key={limit}>{limit}</li>)}</ul>
      </section>
    </>
  );
}

function Scores({ scores }) {
  const isKnown = scores.some(({ planted }) => planted !== null);
  return (
    <section aria-labelledby="results">
      <h2 id="results">Results</h2>
      <p>
        {isKnown
          ? 'Faults were planted in the demo file on purpose, to test the checks. This table counts only the demo file. The list below covers everything that is loaded, so another file can add faults to it, or fill a silence.'
          : 'Nobody knows which faults this data really has, so the checks cannot be scored.'}
      </p>
      <div className="table-box">
        <table>
          <thead>
            <tr><th scope="col">Fault</th><th scope="col">Planted</th><th scope="col">Caught</th><th scope="col">Missed</th><th scope="col">Marked by mistake</th></tr>
          </thead>
          <tbody>
            {scores.map(({ type, countedIn, planted, caught, missed, markedByMistake }) => (
              <tr key={type}>
                <th scope="row">{typeTitle(type)} <span>counted in {countedIn}</span></th>
                <td>{countText(planted)}</td><td>{countText(caught)}</td><td>{countText(missed)}</td><td>{countText(markedByMistake)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {scores.some(({ type, markedByMistake }) => type === 'silentVessel' && markedByMistake > 0) && (
        <p className="table-note">
          The silent vessels counted as marked by mistake were not planted. They are silences that were already in the original data.
        </p>
      )}
    </section>
  );
}
