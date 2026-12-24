import { useId, useRef, useState } from 'react';
import { countText } from '../text/words.js';
import { sendFile } from './sendFile.js';

const RESULT_ROWS = [
  ['added', 'Rows added', 'not seen before'],
  ['repeated', 'Rows repeated', 'seen before'],
  ['marked', 'Rows marked', 'have a problem, kept but not used'],
];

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
      <button type="button" className="load-open" onClick={() => dialog.current.showModal()}>Load a file</button>
      <dialog ref={dialog} className="load" aria-labelledby={`${id}-title`}>
        <h2 id={`${id}-title`}>Load a file</h2>
        <form onSubmit={submit}>
          <label htmlFor={id}>CSV file of vessel positions, up to 60 MB</label>
          <input id={id} type="file" accept=".csv,text/csv" onChange={choose} disabled={answer.loading} />
          <div className="load-buttons">
            <button type="submit" className="primary" disabled={answer.loading}>Load</button>
            <button type="button" onClick={() => dialog.current.close()}>Close</button>
          </div>
        </form>
        <div role="status">
          {answer.loading && <p>Loading. A large file can take a minute.</p>}
          {answer.error && <p className="load-error"><strong>Not loaded.</strong> {answer.error}</p>}
          {answer.result && <Result result={answer.result} />}
        </div>
      </dialog>
    </>
  );
}

function Result({ result }) {
  return (
    <>
      <p className="load-done"><strong>{result.added > 0 ? 'Loaded.' : 'Nothing new in this file.'}</strong></p>
      <table>
        <tbody>
          {RESULT_ROWS.map(([key, label, meaning]) => (
            <tr key={key}><th scope="row">{label}</th><td className="number">{countText(result[key])}</td><td>{meaning}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
