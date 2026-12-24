import { CURRENT_SECONDS, TRAIL_SECONDS } from '../../../shared/picture.js';

const ENTRIES = [
  { mark: <path className="mark-solid" d="M10 1 L17 18 L10 14 L3 18 Z" />, title: 'Moving', text: 'points where it is going' },
  { mark: <circle className="mark-solid" cx="10" cy="10" r="6" />, title: 'Not moving', text: 'says speed 0, or gave no direction' },
  { mark: <circle className="mark-hollow" cx="10" cy="10" r="6" />, title: 'Out of date', text: `no report for over ${CURRENT_SECONDS / 60} min` },
  { mark: <path className="mark-trail" d="M2 15 L8 8 L18 5" />, title: 'Path', text: `last ${TRAIL_SECONDS / 60} min, no line where silent` },
];

export default function Legend() {
  return (
    <ul className="legend" aria-label="What the marks mean">
      {ENTRIES.map(({ mark, title, text }) => (
        <li key={title}>
          <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">{mark}</svg>
          <span><strong>{title}</strong><span className="legend-text">{text}</span></span>
        </li>
      ))}
    </ul>
  );
}
