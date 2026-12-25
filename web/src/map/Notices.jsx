import { clockText } from '../text/time.js';

// Messages on top of the map, for when something is missing or went wrong.
export default function Notices({ view: { status, range, at, problem }, badTime, hasBackground }) {
  const notices = [
    status === 'connecting' && 'Connecting…',
    status === 'lost' && at && `Connection lost. The map stays at ${clockText(at)} UTC. Trying again…`,
    status === 'lost' && !at && !problem && 'The server cannot be reached. Trying again…',
    status === 'open' && range === null && 'There is no data yet. Use "Load a file" to add vessel positions.',
    problem && `The server answered: ${problem}`,
    badTime && 'The time in this link could not be read, so the map opened at its usual time.',
    !hasBackground && 'The background map is not available. The vessels are still shown in the right places.',
  ];
  return (
    <div className="notices" role="status">
      {notices.filter(Boolean).map((text) => <p key={text} className="warning">{text}</p>)}
    </div>
  );
}
