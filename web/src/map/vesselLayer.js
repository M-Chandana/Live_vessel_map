import L from 'leaflet';
import { trailLines } from '../../../shared/picture.js';
import { clockText } from '../text/time.js';
import { ageText, directionOf, markOf, nameText } from '../text/words.js';
import { COLOURS } from './colours.js';
import { placeLabels } from './labels.js';
import { ShipMarker } from './shipMarker.js';

// Draws the vessels. A marker is put exactly where the last report says and stays there until the
// next one. Vessels that look the same as before are left alone, which keeps 700 of them cheap.
export function createVesselLayer(map, onSelect) {
  // Two canvases, so that every marker is above every path.
  map.createPane('trails').style.zIndex = 390;
  const trailCanvas = L.canvas({ pane: 'trails' });
  const markerCanvas = L.canvas({ tolerance: 4 });
  const drawn = new Map(); // Vessel number to { marker, trail, looks, trailLooks, vessel }
  const markers = L.featureGroup().addTo(map);

  markers.bindTooltip((marker) => tooltipContent(drawn.get(marker.mmsi).vessel), { direction: 'top', offset: [0, -10] });
  markers.on('click', (event) => onSelect(event.layer.mmsi));

  function add(vessel) {
    const position = [vessel.latitude, vessel.longitude];
    const marker = new ShipMarker(position, { renderer: markerCanvas });
    marker.mmsi = vessel.mmsi;
    const trail = L.polyline([], { renderer: trailCanvas, interactive: false }).addTo(map);
    markers.addLayer(marker);
    const entry = { marker, trail, looks: '', trailLooks: '', vessel };
    drawn.set(vessel.mmsi, entry);
    return entry;
  }

  function removeMissing(vessels) {
    for (const [mmsi, entry] of drawn) {
      if (vessels.has(mmsi)) continue;
      markers.removeLayer(entry.marker);
      entry.trail.remove();
      drawn.delete(mmsi);
    }
  }

  function chooseLabels(vessels, selectedMmsi) {
    const items = [...vessels.values()].map((vessel) => {
      const { x, y } = map.latLngToLayerPoint([vessel.latitude, vessel.longitude]);
      return { id: vessel.mmsi, x, y, text: labelText(vessel, vessel.mmsi === selectedMmsi) };
    });
    return placeLabels(items, selectedMmsi);
  }

  function drawMarker({ entry, vessel, label, selected, faint }) {
    const mark = markOf(vessel);
    const direction = directionOf(vessel);
    const looks = [vessel.latitude, vessel.longitude, mark, direction, label, selected, faint].join('|');
    if (looks === entry.looks) return;
    entry.looks = looks;
    const { mark: before, selected: wasSelected } = entry.marker.options;
    Object.assign(entry.marker.options, { mark, direction, label, selected, faint });
    entry.marker.setLatLng([vessel.latitude, vessel.longitude]);
    // In a crowded harbour, a vessel that is out of date must not be hidden under current ones.
    if (mark === 'outOfDate') entry.marker.bringToFront();
    else if (before === 'outOfDate' || before === undefined || wasSelected) entry.marker.bringToBack();
  }

  function drawTrail({ entry, vessel: { trail, status }, selected, faint }) {
    const looks = [trail.length, trail[0]?.[2], trail.at(-1)?.[2], status, selected, faint].join('|');
    if (looks === entry.trailLooks) return;
    entry.trailLooks = looks;
    entry.trail.setLatLngs(trailLines(trail));
    const opacity = selected ? 1 : faint ? 0.2 : status === 'outOfDate' ? 0.45 : 0.8;
    entry.trail.setStyle({ color: COLOURS.path, weight: selected ? 4 : 2, opacity });
  }

  return {
    // `selected` is the number of the open vessel. `kind` is the tile that is pressed, or "all".
    // Vessels of other kinds stay on the map, but faint.
    update(vessels, { selected: selectedMmsi, kind }) {
      removeMissing(vessels);
      const labels = chooseLabels(vessels, selectedMmsi);
      const isOneOpen = vessels.has(selectedMmsi);
      for (const vessel of vessels.values()) {
        const entry = drawn.get(vessel.mmsi) ?? add(vessel);
        const selected = vessel.mmsi === selectedMmsi;
        const faint = !selected && kind !== 'all' && markOf(vessel) !== kind;
        entry.vessel = vessel;
        drawMarker({ entry, vessel, label: labels.get(vessel.mmsi) ?? '', selected, faint });
        // Beside an open vessel, the path of another one could be taken for its own.
        drawTrail({ entry, vessel, selected, faint: faint || isOneOpen });
      }
      drawn.get(selectedMmsi)?.marker.bringToFront();
      markers.getTooltip().update(); // Keeps the age right while the pointer rests on a vessel.
    },
  };
}

// Every vessel that is out of date asks for its age. The open one asks for its name as well.
function labelText(vessel, selected) {
  const age = vessel.status === 'outOfDate' ? `${ageText(vessel.ageSeconds)} old` : '';
  return selected ? [nameText(vessel.name), age].filter(Boolean).join(', ') : age;
}

// Names come from files that anyone can write. Leaflet would read a string as HTML, so it gets
// elements whose text is set with textContent.
function tooltipContent(vessel) {
  const lead = vessel.status === 'outOfDate' ? 'Out of date. Last report' : 'Last report';
  const content = document.createElement('div');
  content.append(
    element('strong', nameText(vessel.name)),
    element('div', `MMSI ${vessel.mmsi}`),
    element('div', `${lead} at ${clockText(vessel.reportedAt)} UTC, ${ageText(vessel.ageSeconds)} ago`),
  );
  return content;
}

function element(tag, text) {
  const made = document.createElement(tag);
  made.textContent = text;
  return made;
}
