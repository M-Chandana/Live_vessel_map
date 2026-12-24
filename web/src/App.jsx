import { useEffect, useState } from 'react';

const MESSAGES = {
  checking: 'Checking the backend…',
  ok: 'Backend is running.',
  error: 'Backend is not reachable. Check that it is running, then reload this page.',
};

async function fetchHealth(signal) {
  const res = await fetch('/health', { signal });
  if (!res.ok) throw new Error(`Health check returned ${res.status}`);
  const body = await res.json();
  if (body.status !== 'ok') throw new Error('Unexpected health response');
}

export default function App() {
  const [health, setHealth] = useState('checking');

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal)
      .then(() => setHealth('ok'))
      .catch(() => {
        if (!controller.signal.aborted) setHealth('error');
      });
    return () => controller.abort();
  }, []);

  return (
    <main>
      <h1>Live Vessel Map</h1>
      <p role="status">{MESSAGES[health]}</p>
    </main>
  );
}
