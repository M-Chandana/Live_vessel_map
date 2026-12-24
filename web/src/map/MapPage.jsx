import { useCallback, useState } from 'react';
import { useReplay } from '../replay/useReplay.js';
import { clockText } from '../text/time.js';
import { readMapAddress } from '../text/links.js';
import Controls from './Controls.jsx';
import Legend from './Legend.jsx';
import VesselDetails from './VesselDetails.jsx';
import VesselList from './VesselList.jsx';
import VesselMap from './VesselMap.jsx';
import '../styles/map-page.css';

export default function MapPage() {
  const [address] = useState(() => readMapAddress(window.location.search));
  const [view, replay] = useReplay(address.at);
  const [selected, setSelected] = useState(address.vessel);
  const [focus, setFocus] = useState(address.vessel && { mmsi: address.vessel });
  const [tilesAvailable, setTilesAvailable] = useState(true);

  const select = useCallback((mmsi) => {
    setSelected(mmsi);
    setFocus({ mmsi });
  }, []);

  const { vessels, notShown, status, target } = view;
  const entry = vessels.get(selected) ?? notShown.find(({ mmsi }) => mmsi === selected);

  return (
    <main className="map-page">
      <div className="map-area">
        <Notices view={view} badTime={address.badTime} tilesAvailable={tilesAvailable} />
        <VesselMap
          vessels={vessels}
          ready={status === 'open' && target === null}
          selected={selected}
          focus={focus}
          onSelect={setSelected}
          onTiles={setTilesAvailable}
        />
      </div>
      <Legend />
      <Controls view={view} replay={replay} />
      <aside className="side">
        {selected && status !== 'connecting' && <VesselDetails mmsi={selected} entry={entry} onClose={() => setSelected(null)} />}
        <VesselList vessels={vessels} notShown={notShown} selected={selected} onSelect={select} />
      </aside>
    </main>
  );
}

function Notices({ view, badTime, tilesAvailable }) {
  const { status, range, at, problem } = view;
  const notices = [];
  if (status === 'connecting') notices.push('Connecting…');
  if (status === 'lost') {
    if (at) notices.push(`Connection lost. The map stays at ${clockText(at)} UTC. Trying again…`);
    else if (!problem) notices.push('The server cannot be reached. Trying again…');
  }
  if (status === 'open' && range === null) notices.push('There is no data yet. Use "Load a file" to add vessel positions.');
  if (problem) notices.push(`The server answered: ${problem}`);
  if (badTime) notices.push('The time in this link could not be read, so the map opened at its usual time.');
  if (!tilesAvailable) notices.push('The background map is not available. The vessels are still shown in the right places.');
  return (
    <div className="notices" role="status">
      {notices.map((text) => <p key={text}>{text}</p>)}
    </div>
  );
}
