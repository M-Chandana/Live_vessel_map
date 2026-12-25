import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const folder = (path) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig(({ mode }) => {
  // Used by this config only. Nothing from .env is sent to the browser.
  const { API_PORT = '3000' } = loadEnv(mode, folder('..'), 'API_');
  const target = `http://127.0.0.1:${API_PORT}`;

  return {
    plugins: [react()],
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      // The code in shared/ is used by the API as well. Nothing else outside web/ is served.
      fs: { allow: [folder('.'), folder('../shared'), folder('../node_modules')] },
      proxy: {
        // Patterns, so that the page /fault-report is not sent to the API.
        '^/(health|imports|vessels|faults|summary)(/|\\?|$)': target,
        '^/replay(\\?|$)': { target, ws: true },
      },
    },
  };
});
