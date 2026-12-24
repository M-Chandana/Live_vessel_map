import L from 'leaflet';
import { trailLines } from '../../../shared/picture.js';
import { ageText, directionOf, nameText } from '../text/words.js';
import { placeLabels } from './labels.js';
import { COLOURS, ShipMarker } from './shipMarker.js';

// Draws the vessels. A marker is put exactly where the last report says and stays there until the
// next one. Vessels that look the same as before are left alone, which keeps 700 of them cheap.
export function createVesselLayer(map, onSelect) {
  // Two canvases, so that every marker is above every trail.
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

  function chooseLabels(vessels, selectedMmsi) {
    const items = [...vessels.values()].map((vessel) => {
      const { x, y } = map.latLngToLayerPoint([vessel.latitude, vessel.longitude]);
      return { id: vessel.mmsi, x, y, text: labelText(vessel, vessel.mmsi === selectedMmsi) };
    });
    return placeLabels(items, selectedMmsi);
  }

  function drawMarker(entry, vessel, label, selected) {
    const outOfDate = vessel.status === 'outOfDate';
    const direction = directionOf(vessel);
    const looks = [vessel.latitude, vessel.longitude, outOfDate, direction, label, selected].join('|');
    if (looks === entry.looks) return;
    entry.looks = looks;
    Object.assign(entry.marker.options, { outOfDate, direction, label, selected });
    entry.marker.setLatLng([vessel.latitude, vessel.longitude]);
  }

  function drawTrail(entry, { trail, status }, selected, faint) {
    const looks = [trail.length, trail[0]?.[2], trail.at(-1)?.[2], status, selected, faint].join('|');
    if (looks === entry.trailLooks) return;
    entry.trailLooks = looks;
    entry.trail.setLatLngs(trailLines(trail));
    const opacity = selected ? 0.9 : faint ? 0.25 : 0.55;
    entry.trail.setStyle({ color: COLOURS[status], weight: selected ? 4 : 2, opacity });
  }

  return {
    update(vessels, selectedMmsi) {
      for (const [mmsi, entry] of drawn) {
        if (vessels.has(mmsi)) continue;
        markers.removeLayer(entry.marker);
        entry.trail.remove();
        drawn.delete(mmsi);
      }
      const labels = chooseLabels(vessels, selectedMmsi);
      for (const vessel of vessels.values()) {
        const entry = drawn.get(vessel.mmsi) ?? add(vessel);
        const selected = vessel.mmsi === selectedMmsi;
        entry.vessel = vessel;
        drawMarker(entry, vessel, labels.get(vessel.mmsi) ?? '', selected);
        // Beside a selected vessel, the path of another one could be taken for its own.
        drawTrail(entry, vessel, selected, vessels.has(selectedMmsi));
      }
      drawn.get(selectedMmsi)?.marker.bringToFront();
      markers.getTooltip().update(); // Keeps the age right while the pointer rests on a vessel.
    },
  };
}

// Every vessel that is out of date asks for its age. The selected one asks for its name as well.
function labelText(vessel, selected) {
  const age = vessel.status === 'outOfDate' ? `${ageText(vessel.ageSeconds)} old` : '';
  return selected ? [nameText(vessel.name), age].filter(Boolean).join(', ') : age;
}

// Names come from files that anyone can write. Leaflet would read a string as HTML, so it gets
// elements whose text is set with textContent.
function tooltipContent(vessel) {
  const name = document.createElement('strong');
  name.textContent = nameText(vessel.name);
  const age = document.createElement('div');
  const lead = vessel.status === 'outOfDate' ? 'Out of date. Last report' : 'Last report';
  age.textContent = `${lead} ${ageText(vessel.ageSeconds)} ago`;
  const content = document.createElement('div');
  content.append(name, age);
  return content;
}
