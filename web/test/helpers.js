import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

// Vite turns the page's own files into code that Node can run.
export const startVite = () => createServer({
  root: fileURLToPath(new URL('..', import.meta.url)),
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
});

// Everything Leaflet asks of a canvas, without drawing anything. `more` can write down what is asked.
export const fakeCanvas = (more = {}) => new Proxy(more, { get: (target, key) => target[key] ?? (() => {}) });
