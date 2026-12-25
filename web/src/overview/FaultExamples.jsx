import Mark from '../components/Mark.jsx';
import { mapLink, readMapAddress } from '../text/links.js';
import { nameText } from '../text/words.js';

// One vessel for each kind of fault. `examples` is the answer of faultExamples().
export default function FaultExamples({ examples, onOpen }) {
  // An ordinary press stays on this page. Opening in a new tab still works, because it is a real link.
  function open(event) {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    onOpen(readMapAddress(event.currentTarget.search));
  }

  if (examples.length === 0) return <p className="note">No faults were found.</p>;
  return (
    <ul className="examples">
      {examples.map(({ type, mark, title, count, fault, text }) => (
        <li key={type}>
          <a href={mapLink(fault)} onClick={open}>
            <Mark type={mark} />
            <strong>{title}</strong> <span className="example-count">{count}</span>
            <span className="example">{nameText(fault.name)}: {text}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
