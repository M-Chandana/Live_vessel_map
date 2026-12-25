import { useId, useState } from 'react';
import { readJump } from '../text/time.js';

// "Go to time": reads what a person types, and says what is wrong if it cannot be used.
export default function JumpForm({ at, range, disabled, onJump }) {
  const id = useId();
  const [text, setText] = useState('');
  const [error, setError] = useState(null);

  function type(event) {
    setText(event.target.value);
    setError(null); // It was about the text before.
  }

  // Someone who leaves the form for another control has moved on, and so does the error.
  function leave(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) setError(null);
  }

  function submit(event) {
    event.preventDefault();
    const result = readJump(text, { at, range });
    setError(result.error ?? null);
    if (result.time) onJump(result.time);
  }

  return (
    <form className="jump" onSubmit={submit} onBlur={leave} noValidate>
      <label htmlFor={id}>Go to time</label>
      <input
        id={id}
        value={text}
        placeholder="00:40"
        autoComplete="off"
        disabled={disabled}
        aria-invalid={error !== null}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={type}
      />
      <button type="submit" disabled={disabled}>Go</button>
      {error && <p id={`${id}-error`} className="error field-error" role="alert">{error}</p>}
    </form>
  );
}
