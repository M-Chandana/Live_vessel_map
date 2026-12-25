import L from 'leaflet';

const GIVE_UP_MS = 8000; // A blocked network may never answer at all.

// Adds the pictures of land and water from OpenStreetMap. Calls onChange(false) when none arrive.
export function addBackground(map, onChange) {
  let arrived = 0;
  let timer = null;
  const pictures = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    className: 'map-background',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  });
  const check = () => {
    clearTimeout(timer);
    onChange(arrived > 0);
  };
  pictures.on('loading', () => {
    arrived = 0;
    clearTimeout(timer);
    timer = setTimeout(check, GIVE_UP_MS);
  });
  pictures.on('tileload', () => {
    arrived += 1;
    if (arrived === 1) onChange(true);
  });
  pictures.on('load', check);
  pictures.on('remove', () => clearTimeout(timer));
  pictures.addTo(map);
}
