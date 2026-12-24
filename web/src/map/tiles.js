import L from 'leaflet';

const GIVE_UP_MS = 8000; // A blocked network may never answer at all.

// Adds the background map. Calls onChange(false) when none of its pictures arrive.
export function addTiles(map, onChange) {
  let arrived = 0;
  let timer = null;
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    className: 'map-tiles',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  });
  const check = () => {
    clearTimeout(timer);
    onChange(arrived > 0);
  };
  tiles.on('loading', () => {
    arrived = 0;
    clearTimeout(timer);
    timer = setTimeout(check, GIVE_UP_MS);
  });
  tiles.on('tileload', () => {
    arrived += 1;
    if (arrived === 1) onChange(true);
  });
  tiles.on('load', check);
  tiles.on('remove', () => clearTimeout(timer));
  tiles.addTo(map);
}
