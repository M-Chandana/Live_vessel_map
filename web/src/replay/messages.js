import { advance } from '../../../shared/picture.js';

export const EMPTY_VIEW = { at: null, range: null, imports: 0, playing: false, rate: 1, vessels: new Map(), notShown: [] };

// Applies one server message to what is on screen and returns the new view. A message sent before
// the latest jump describes a time the user has already left, so it changes nothing.
export function applyMessage(view, message, latestJump) {
  if (message.jump < latestJump) return view;
  const { at, playing, rate } = message;

  if (message.type === 'picture') {
    const vessels = new Map(message.vessels.map((vessel) => [vessel.mmsi, vessel]));
    return { at, playing, rate, range: message.range, imports: message.imports, vessels, notShown: message.notShown };
  }
  if (message.type === 'reports') {
    const vessels = advance(view.vessels, message.reports, at);
    const notShown = view.notShown.filter(({ mmsi }) => !vessels.has(mmsi));
    return { ...view, at, playing, rate, vessels, notShown };
  }
  // A state message brings no reports, so the time shown stays the time of the picture.
  if (message.type === 'state') return { ...view, playing, rate };
  return view;
}
