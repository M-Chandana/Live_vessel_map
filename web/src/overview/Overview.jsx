import '../styles/overview.css';
import { useMemo } from 'react';
import { ACTIVITY, EXAMPLES, explainRows } from '../text/explain.js';
import ActivityChart from './ActivityChart.jsx';
import { faultExamples } from './examples.js';
import FaultExamples from './FaultExamples.jsx';
import Panel from './Panel.jsx';
import Quality from './Quality.jsx';
import { splitRows } from './splitRows.js';
import { useOverview } from './useOverview.js';

// The three panels under the map. `fleet` has the number of vessels of each kind on the map.
export default function Overview({ view, fleet, onJump, onOpen }) {
  const { summary, report, error } = useOverview({ imports: view.imports, connected: view.status === 'open' });
  if (!summary) return <Waiting text={waitingText(error, view.status)} />;
  return <Loaded summary={summary} report={report} view={view} fleet={fleet} onJump={onJump} onOpen={onOpen} />;
}

function Loaded({ summary, report, view, fleet, onJump, onOpen }) {
  const rows = useMemo(() => splitRows(summary, report.faults), [summary, report]);
  const examples = useMemo(() => faultExamples(report.faults, summary.range), [summary, report]);
  return (
    <div className="overview">
      <Panel title="Data quality" explanation={explainRows(rows)} hasReportLink>
        <Quality rows={rows} scores={report.scores} />
      </Panel>
      <Panel title="Vessels over time" explanation={ACTIVITY}>
        {summary.range && view.at
          ? <ActivityChart activity={summary.activity} range={summary.range} at={view.at} fleet={fleet} onJump={onJump} />
          : <p className="note">There are no usable reports yet.</p>}
      </Panel>
      <Panel title="Faults to look at" explanation={EXAMPLES} hasReportLink>
        <FaultExamples examples={examples} onOpen={onOpen} />
      </Panel>
    </div>
  );
}

function Waiting({ text }) {
  return (
    <div className="overview">
      {['Data quality', 'Vessels over time', 'Faults to look at'].map((title) => (
        <Panel key={title} title={title}><p className="note">{text}</p></Panel>
      ))}
    </div>
  );
}

function waitingText(error, status) {
  if (error) return `This could not be loaded. ${error}`;
  return status === 'lost' ? 'Waiting for the server…' : 'Loading…';
}
