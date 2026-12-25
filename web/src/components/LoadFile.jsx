import '../styles/load-file.css';
import { useId, useRef, useState } from 'react';
import { countText } from '../text/words.js';
import Icon from './Icon.jsx';
import { MAX_MB, sendFile } from './sendFile.js';

// The numbers of the answer. A repeated row inside a new file is added and marked too, so these
// three do not add up to the number of rows.
const RESULTS = [
  { key: 'added', label: 'Added', meaning: 'new rows stored' },
  { key: 'repeated', label: 'Repeated', meaning: 'exact copies of earlier rows' },
  { key: 'marked', label: 'Marked', meaning: 'added rows with a problem, not used' },
];

// The "Load a file" button and its window.
export default function LoadFile({ onLoaded }) {
  const id = useId();
  const dialog = useRef(null);
  const [file, setFile] = useState(null);
  const [answer, setAnswer] = useState({}); // { loading }, { result } or { error }

  async function submit(event) {
    event.preventDefault();
    if (!file) return setAnswer({ error: 'Choose a file first.' });
    setAnswer({ loading: true });
    const outcome = await sendFile(file);
    setAnswer(outcome);
    if (outcome.result?.added > 0) onLoaded();
  }

  function choose(event) {
    setFile(event.target.files[0] ?? null);
    setAnswer({});
  }

  return (
    <>
      <button type="button" className="load-open menu-item" onClick={() => dialog.current.showModal()}>
        <Icon name="load" />
        Load a file
      </button>
      <dialog ref={dialog} className="load" aria-labelledby={`${id}-title`}>
        <h2 id={`${id}-title`}>Load a file</h2>
        <p className="load-about">
          Every row is checked and kept. A row with a problem is marked, and loading a file twice adds nothing.
        </p>
        <form onSubmit={submit}>
          <label htmlFor={id}>CSV file of vessel positions, up to {MAX_MB} MB</label>
          <input id={id} type="file" accept=".csv,text/csv" onChange={choose} disabled={answer.loading} />
          <div className="load-buttons">
            <button type="submit" className="primary" disabled={answer.loading}>Load</button>
            <button type="button" onClick={() => dialog.current.close()}>Close</button>
          </div>
        </form>
        <div role="status">
          {answer.loading && <p>Loading. A large file can take a minute.</p>}
          {answer.error && <p className="error"><strong>Not loaded.</strong> {answer.error}</p>}
          {answer.result && <Result result={answer.result} />}
        </div>
      </dialog>
    </>
  );
}

function Result({ result }) {
  return (
    <>
      <p><strong>{result.added > 0 ? 'Loaded.' : 'Nothing new in this file.'}</strong></p>
      <ul className="load-results">
        {RESULTS.map(({ key, label, meaning }) => (
          <li key={key}>
            <span>{label}</span> <strong>{countText(result[key])}</strong> <small>{meaning}</small>
          </li>
        ))}
      </ul>
    </>
  );
}
