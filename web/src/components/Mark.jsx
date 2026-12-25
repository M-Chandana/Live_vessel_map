import { piecesOf } from '../map/shapes.js';

// The small signs: one for each kind of vessel, one for a path, and one for repeated rows. Those of
// the vessels are the 3D models of the map. Each of them is one picture that is made only once,
// because the vessel list can have thousands of rows. The others are lines, with the colours of
// styles/base.css.
const VESSELS = {
  moving: pictureOf(piecesOf('moving', 60), '-24 -15 37 37'),
  still: pictureOf(piecesOf('still', 60), '-15 -17 30 30'),
  outOfDate: pictureOf(piecesOf('outOfDate', null), '-10 -11.5 20 20'),
};
const LINES = {
  notShown: 'M3 10 H17',
  copies: 'M3 3 H13 V13 H3 Z M7 13 V17 H17 V7 H13',
  path: 'M2 15 L8 8 L18 5',
};

export default function Mark({ type }) {
  if (VESSELS[type]) return <img className="mark mark-vessel" src={VESSELS[type]} alt="" />;
  return <svg className={`mark mark-${type}`} viewBox="0 0 20 20" aria-hidden="true"><path d={LINES[type]} /></svg>;
}

// `box` is the part of the model to show: left, top, width and height.
function pictureOf(pieces, box) {
  const paths = pieces.map(({ lines, colour, width }) => (
    `<path d="${lines.map(pathOf).join('')}" fill="${colour}" stroke="${colour}" stroke-width="${width}"/>`));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" stroke-linejoin="round">${paths.join('')}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function pathOf(corners) {
  return `M${corners.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;
}
