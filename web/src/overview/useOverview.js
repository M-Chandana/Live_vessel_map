import { useEffect, useState } from 'react';
import { fetchReport } from '../faults/fetchReport.js';
import { fetchAnswer } from '../text/answers.js';

const RETRY_MS = 10_000;

// The totals and the fault report of everything loaded. Read again when the number of loaded files
// changes, whoever loaded them, after a lost connection, and some time after a failure.
export function useOverview({ imports, connected }) {
  const [state, setState] = useState({ summary: null, report: null, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!connected) return undefined;
    const controller = new AbortController();
    const { signal } = controller;
    let timer = null;
    Promise.all([fetchAnswer('/summary', signal), fetchReport({ signal })])
      .then(([summary, report]) => setState({ summary, report, error: null }))
      .catch((err) => {
        if (signal.aborted) return;
        setState({ summary: null, report: null, error: err.message });
        timer = setTimeout(() => setAttempt((count) => count + 1), RETRY_MS);
      });
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [imports, connected, attempt]);

  return state;
}
