import { useEffect, useState } from 'react';
import { fetchReport } from '../faults/fetchReport.js';

const NOTHING = { faults: [], failed: false };

// The faults of the selected vessel. They are read again when the number of loaded files changes,
// whoever loaded them, and after a lost connection.
export function useFaults(mmsi, { imports, connected }) {
  const [answer, setAnswer] = useState({ mmsi: null, ...NOTHING });

  useEffect(() => {
    if (!mmsi || !connected) return undefined;
    const controller = new AbortController();
    fetchReport({ mmsi, signal: controller.signal })
      .then(({ faults }) => setAnswer({ mmsi, faults, failed: false }))
      .catch(() => {
        if (!controller.signal.aborted) setAnswer({ mmsi, faults: [], failed: true });
      });
    return () => controller.abort();
  }, [mmsi, imports, connected]);

  return answer.mmsi === mmsi ? answer : NOTHING; // Never those of the vessel selected before.
}
