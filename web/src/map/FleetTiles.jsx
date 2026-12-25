import Tile from '../components/Tile.jsx';
import { explainFleet } from '../text/explain.js';
import { countText, MARK_MEANING, MARK_TEXT } from '../text/words.js';

const KINDS = Object.keys(MARK_TEXT);

// The numbers above the map. They are also the key to its marks. Pressing a tile chooses that kind of
// vessel: only those stay in the list, and the others turn faint on the map. `fleet` is null until
// the first answer of the server.
export default function FleetTiles({ fleet, kind, onKind }) {
  const explanations = fleet ? explainFleet(fleet) : {};
  return (
    <ul className="tiles fleet" aria-label="Vessels at the time on the clock">
      <Tile
        label="All vessels"
        value={fleet?.all}
        meaning={fleet ? shownText(fleet) : 'No data yet'}
        explanation={explanations.all}
        aria-pressed={kind === 'all'}
        onClick={() => onKind('all')}
      >
        <SharesBar fleet={fleet} />
      </Tile>
      {KINDS.map((value) => (
        <Tile
          key={value}
          mark={value}
          label={MARK_TEXT[value]}
          value={fleet?.[value]}
          meaning={MARK_MEANING[value]}
          explanation={explanations[value]}
          aria-pressed={kind === value}
          onClick={() => onKind(value)}
        />
      ))}
    </ul>
  );
}

const shownText = ({ onMap, notShown }) => `${countText(onMap)} on the map, ${countText(notShown)} not shown`;

// How all vessels are divided over the four kinds. The tiles beside it have the same numbers.
function SharesBar({ fleet }) {
  return (
    <span className="shares" aria-hidden="true">
      {KINDS.filter((value) => fleet?.[value] > 0).map((value) => (
        <span key={value} className={`share-${value}`} style={{ flexGrow: fleet[value] }} />
      ))}
    </span>
  );
}
