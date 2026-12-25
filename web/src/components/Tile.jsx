import '../styles/tiles.css';
import { countText } from '../text/words.js';
import Explain from './Explain.jsx';
import Mark from './Mark.jsx';

// One number: its name, its value and what it means, with more behind the "i". A tile with an `href`
// is a link, and any other tile is a button. `children` are drawn above the meaning. Without a value
// yet, the tile shows a dash and has no "i".
export default function Tile({ mark, label, value, meaning, explanation, children, ...action }) {
  const Action = action.href ? 'a' : 'button';
  return (
    <li className="tile">
      <Action type={action.href ? undefined : 'button'} className="tile-action" {...action}>
        <span className="tile-label">{mark && <Mark type={mark} />}{label}</span>
        <strong className="tile-value">{countText(value)}</strong>
        <span className="tile-meaning">{children}{meaning}</span>
      </Action>
      {explanation && <Explain title={label} text={explanation} />}
    </li>
  );
}
