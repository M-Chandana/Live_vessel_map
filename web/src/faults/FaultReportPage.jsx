import '../styles/fault-report.css';
import { useEffect, useState } from 'react';
import Tile from '../components/Tile.jsx';
import FaultGroup from './FaultGroup.jsx';
import { fetchReport } from './fetchReport.js';
import { groupFaults, groupLimits } from './groups.js';
import ScoreTable from './ScoreTable.jsx';

// The second page: how well the checks work, everything they found, and what they cannot find.
export default function FaultReportPage({ filesLoaded }) {
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchReport({ signal: controller.signal })
      .then((answer) => {
        setReport(answer);
        setError(null);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [filesLoaded]);

  return (
    <main className="report">
      <h1>Fault report</h1>
      <p className="report-about">Problems found in the loaded data. Nothing was deleted: faulty rows are kept and marked.</p>
      {error && (
        <p className="error" role="alert">
          <strong>The report could not be loaded.</strong> {error} Reload the page to try again.
        </p>
      )}
      {!error && !report && <p role="status">Loading the report…</p>}
      {report && <Report report={report} />}
    </main>
  );
}

function Report({ report: { scores, faults, limits } }) {
  const groups = groupFaults(faults);
  return (
    <>
      <ul className="tiles report-tiles" aria-label="Faults found">
        {groups.map(({ type, mark, title, count, unit, meaning, about }) => (
          <Tile
            key={type}
            mark={mark}
            label={title}
            value={count}
            meaning={`${unit} ${meaning}`}
            explanation={[about]}
            href={`#${type}`}
          />
        ))}
      </ul>
      <ScoreTable scores={scores} />
      <section aria-labelledby="found">
        <h2 id="found">What was found</h2>
        {groups.map((group) => <FaultGroup key={group.type} {...group} />)}
      </section>
      <section aria-labelledby="limits">
        <h2 id="limits">What these checks cannot find</h2>
        <div className="limits">
          {groupLimits(limits).map(({ subject, texts }) => (
            <div key={subject}>
              <h3>{subject}</h3>
              <ul>{texts.map((text) => <li key={text}>{text}</li>)}</ul>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
