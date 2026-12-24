import { useEffect, useState, useSyncExternalStore } from 'react';
import { createReplay } from './connection.js';

function openSocket(address) {
  const url = new URL(address, window.location.href);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return new WebSocket(url);
}

// Returns what to show and the replay to control. `at` is the time to open, or null.
export function useReplay(at) {
  const [replay] = useState(() => createReplay({ openSocket, at }));
  useEffect(() => {
    replay.start();
    return replay.stop;
  }, [replay]);
  return [useSyncExternalStore(replay.subscribe, replay.getState), replay];
}
