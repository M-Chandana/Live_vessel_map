import '../styles/map-page.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import Explain from '../components/Explain.jsx';
import Icon from '../components/Icon.jsx';
import Mark from '../components/Mark.jsx';
import Overview from '../overview/Overview.jsx';
import { useReplay } from '../replay/useReplay.js';
import { PATH, PATH_TITLE } from '../text/explain.js';
import { readMapAddress } from '../text/links.js';
import { openingTime } from '../text/time.js';
import Controls from './Controls.jsx';
import { countFleet } from './fleet.js';
import FleetTiles from './FleetTiles.jsx';
import Notices from './Notices.jsx';
import { silencesOf } from './timeline.js';
import { useFaults } from './useFaults.js';
import VesselDetails from './VesselDetails.jsx';
import VesselList, { focusRow } from './VesselList.jsx';
import VesselMap from './VesselMap.jsx';

// The first page. It holds what the reader chose, and hands the replay on to every part. `loaded` is
// the time and the area of the file loaded last on this page, or null.
export default function MapPage({ loaded }) {
  const [address] = useState(() => readMapAddress(window.location.search));
  const [view, replay] = useReplay(address.at);
  const [kind, setKind] = useState('all'); // The tile that is pressed.
  // The open vessel, or null. `centre` says whether the map has to go there. This is one value, so
  // the map can never go to a vessel that is not open any more.
  const [chosen, setChosen] = useState(address.vessel && { mmsi: address.vessel, centre: true });
  const [area, setArea] = useState(address.area); // Where the map goes. A new object does that again.
  const [badTime, setBadTime] = useState(address.badTime);
  const [hasBackground, setHasBackground] = useState(true);
  const [showPanels, setShowPanels] = useState(true);

  const { at, vessels, notShown, status, target, range, imports } = view;
  const fleet = useMemo(() => countFleet({ at, vessels, notShown }), [at, vessels, notShown]);
  const selected = chosen?.mmsi ?? null;
  const entry = vessels.get(selected) ?? notShown.find(({ mmsi }) => mmsi === selected);
  const isOpen = selected !== null && at !== null; // Before the first answer nobody knows if the data has it.
  const { faults, failed } = useFaults(selected, { imports, connected: status === 'open' });
  const silences = useMemo(() => (range ? silencesOf(faults, range) : []), [faults, range]);

  const openVessel = useCallback((mmsi) => setChosen({ mmsi, centre: true }), []);

  // Goes back to the list, and to the row of the vessel that was open. flushSync shows the list at
  // once, because the keyboard cannot go to a hidden row.
  function close() {
    flushSync(() => setChosen(null));
    focusRow(selected);
  }

  // A tile is about the vessels in the list, so an open vessel makes room for the list.
  function chooseKind(value) {
    setKind(value);
    setChosen(null);
  }

  // The message about an unreadable time in the address has done its work at the first jump.
  function jump(time) {
    setBadTime(false);
    replay.jump(time);
  }

  // A loaded file takes the map to its own vessels, once, as soon as the replay has heard of them.
  const visited = useRef(null);
  useEffect(() => {
    const isKnown = loaded && range && range.from <= loaded.from && loaded.to <= range.to;
    if (!isKnown || visited.current === loaded) return;
    visited.current = loaded;
    chooseKind('all'); // A pressed tile or an open vessel would hide them.
    setArea(loaded);
    jump(openingTime(loaded));
  }, [loaded, range]);

  // On a phone the examples are far below the details, so a vessel opened there is brought into sight.
  const page = useRef(null);
  const reveal = useRef(false);
  useEffect(() => {
    if (reveal.current) page.current.querySelector('.details')?.scrollIntoView({ block: 'nearest' });
    reveal.current = false;
  }, [chosen]);

  function openExample({ vessel, at: time }) {
    if (time) jump(time);
    reveal.current = true;
    openVessel(vessel);
  }

  return (
    <main ref={page} className={showPanels ? 'map-page' : 'map-page without-panels'}>
      <h1 className="hidden">Map of vessels</h1>
      <FleetTiles fleet={fleet} kind={kind} onKind={chooseKind} />

      <div className="map-area">
        <VesselMap
          vessels={vessels}
          ready={status === 'open' && target === null}
          kind={kind}
          selected={selected}
          focus={chosen?.centre ? chosen : null}
          area={area}
          onSelect={(mmsi) => setChosen({ mmsi, centre: false })}
          onBackground={setHasBackground}
        />
        <Notices view={view} badTime={badTime} hasBackground={hasBackground} />
        <button type="button" className="map-size" onClick={() => setShowPanels(!showPanels)}>
          <Icon name={showPanels ? 'larger' : 'smaller'} />
          {showPanels ? 'Larger map' : 'Show panels'}
        </button>
        <div className="path-key">
          <Mark type="path" />
          {PATH_TITLE}
          <Explain title={PATH_TITLE} text={PATH} />
        </div>
      </div>

      <aside className="side">
        {isOpen && (
          <VesselDetails
            mmsi={selected}
            entry={entry}
            range={range}
            silences={silences}
            silencesFailed={failed}
            onClose={close}
          />
        )}
        <VesselList vessels={vessels} notShown={notShown} kind={kind} hidden={isOpen} onKind={chooseKind} onSelect={openVessel} />
      </aside>

      <Controls view={view} silences={silences} replay={replay} onJump={jump} />
      <Overview view={view} fleet={fleet} onJump={jump} onOpen={openExample} />
    </main>
  );
}
