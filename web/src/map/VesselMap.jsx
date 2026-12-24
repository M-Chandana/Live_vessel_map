import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { addTiles } from './tiles.js';
import { createVesselLayer } from './vesselLayer.js';

const HOUSTON = [[29.2, -95.3], [29.9, -94.5]]; // Shown until the first vessels arrive.
const CLOSE_ZOOM = 13;

// `focus` is { mmsi } for the vessel to centre. A new object centres it again.
export default function VesselMap({ vessels, ready, selected, focus, onSelect, onTiles }) {
  const box = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const latest = useRef(null);
  const fitted = useRef(false);
  const centred = useRef(null);
  latest.current = { vessels, selected, onSelect, onTiles };

  useEffect(() => {
    const map = L.map(box.current, { zoomSnap: 0.5 }).fitBounds(HOUSTON);
    map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
    L.control.scale({ position: 'bottomright' }).addTo(map);
    addTiles(map, (available) => latest.current.onTiles(available));
    const layer = createVesselLayer(map, (mmsi) => latest.current.onSelect(mmsi));
    // How many labels fit depends on the zoom.
    map.on('zoomend', () => layer.update(latest.current.vessels, latest.current.selected));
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

  useEffect(() => {
    layerRef.current.update(vessels, selected);
  }, [vessels, selected]);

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
        Show all vessels
      </button>
    </>
  );
}

function showAll(map, vessels) {
  const positions = [...vessels.values()].map(({ latitude, longitude }) => [latitude, longitude]);
  map.fitBounds(positions, { padding: [24, 24], maxZoom: CLOSE_ZOOM, animate: false });
}
