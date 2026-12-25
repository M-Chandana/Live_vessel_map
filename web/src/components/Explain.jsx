import '../styles/tiles.css';
import { useId } from 'react';
import Icon from './Icon.jsx';

// A small "i" button that opens an explanation. The browser opens it, puts it beside the button, and
// closes it with Escape or a press anywhere else, so there is no code for that here.
// `text` is a list of short paragraphs, from text/explain.js or faults/groups.js.
export default function Explain({ title, text }) {
  const id = useId();
  return (
    <>
      <button type="button" className="explain" popoverTarget={id} aria-label={`Explain: ${title}`}>
        <Icon name="info" />
      </button>
      <div id={id} popover="auto" className="explanation">
        <strong>{title}</strong>
        {text.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      </div>
    </>
  );
}
