import 'leaflet/dist/leaflet.css';
import '../styles/map.css';
import L from 'leaflet';
import { useEffect, useRef } from 'react';
import Icon from '../components/Icon.jsx';
import { addBackground } from './background.js';
import { createVesselLayer } from './vesselLayer.js';

const HOUSTON = [[29.2, -95.3], [29.9, -94.5]]; // Shown until the first vessels arrive.
const CLOSE_ZOOM = 13;

// Joins React and Leaflet. React says what to show, and Leaflet draws it and moves the map.
// `kind` is the tile that is pressed. `focus` is { mmsi } for the vessel to put in the middle, and
// `area` is { south, west, north, east } for a place to show. A new object does that again.
export default function VesselMap({ vessels, ready, kind, selected, focus, area, onSelect, onBackground }) {
  const box = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const latest = useRef(null); // What Leaflet's own events need to know.
  const fitted = useRef(false);
  const centred = useRef(null);
  latest.current = { vessels, kind, selected, onSelect, onBackground };

  // Makes the map once, and takes it away with the page.
  useEffect(() => {
    const wantsLessMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const map = L.map(box.current, { zoomSnap: 0.5, zoomAnimation: !wantsLessMotion }).fitBounds(HOUSTON);
    map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
    const scale = L.control.scale({ position: 'bottomright', imperial: false, maxWidth: 60 }).addTo(map);
    scale.getContainer().title = 'Map scale: the line is as long as this distance on the map.';
    addBackground(map, (available) => latest.current.onBackground(available));
    const layer = createVesselLayer(map, (mmsi) => latest.current.onSelect(mmsi));
    map.on('zoomend', () => layer.update(latest.current.vessels, latest.current)); // More labels fit when zoomed in.
    const resized = new ResizeObserver(() => map.invalidateSize());
    resized.observe(box.current);
    mapRef.current = map;
    layerRef.current = layer;
    return () => {
      resized.disconnect();
      map.remove();
      fitted.current = false;
      centred.current = null;
    };
  }, []);

  // Draws the vessels again when the replay brings something new, or the reader chooses something.
  useEffect(() => {
    layerRef.current.update(vessels, { selected, kind });
  }, [vessels, selected, kind]);

  useEffect(() => {
    if (!area) return;
    fitted.current = true; // This is the first view, if there was none yet.
    fit(mapRef.current, [[area.south, area.west], [area.north, area.east]]);
  }, [area]);

  // Shows all vessels once, when the first ones arrive.
  useEffect(() => {
    if (!ready || vessels.size === 0 || fitted.current) return;
    fitted.current = true;
    showAll(mapRef.current, vessels);
  }, [ready, vessels]);

  // Waits until the vessel has a position, then centres it once.
  useEffect(() => {
    const vessel = ready && focus && vessels.get(focus.mmsi);
    if (!vessel || centred.current === focus) return;
    centred.current = focus;
    const map = mapRef.current;
    map.setView([vessel.latitude, vessel.longitude], Math.max(map.getZoom(), CLOSE_ZOOM), { animate: false });
  }, [ready, focus, vessels]);

  return (
    <>
      <div ref={box} className="map" role="region" aria-label="Map of vessels. The vessel list has the same information as text." />
      <button type="button" className="show-all" disabled={vessels.size === 0} onClick={() => showAll(mapRef.current, vessels)}>
        <Icon name="wholeArea" />
        Show all vessels
      </button>
    </>
  );
}

function showAll(map, vessels) {
  fit(map, [...vessels.values()].map(({ latitude, longitude }) => [latitude, longitude]));
}

// On a phone, the buttons above and the path key and scale below take the whole width of the map, so
// the vessels get their place in between. A very low map has no room for that.
function fit(map, positions) {
  const { x: width, y: height } = map.getSize();
  const [above, below] = width < 500 && height > 220 ? [46, 62] : [24, 24];
  map.fitBounds(positions, { paddingTopLeft: [24, above], paddingBottomRight: [24, below], maxZoom: CLOSE_ZOOM, animate: false });
}
