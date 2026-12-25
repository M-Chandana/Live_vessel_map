// The small signs: one for each kind of vessel, one for a path, and one for repeated rows. The map
// draws the same shapes in map/shipMarker.js. Their colours are in styles/base.css.
const SHAPES = {
  moving: <path d="M10 1 L17 18 L10 14 L3 18 Z" />,
  still: <circle cx="10" cy="10" r="6.5" />,
  outOfDate: <circle cx="10" cy="10" r="6.5" />,
  notShown: <path d="M3 10 H17" />,
  copies: <path d="M3 3 H13 V13 H3 Z M7 13 V17 H17 V7 H13" />,
  path: <path d="M2 15 L8 8 L18 5" />,
};

export default function Mark({ type }) {
  return (
    <svg className={`mark mark-${type}`} viewBox="0 0 20 20" aria-hidden="true">
      {SHAPES[type]}
    </svg>
  );
}
