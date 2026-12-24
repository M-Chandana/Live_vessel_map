import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const projectRoot = fileURLToPath(new URL('..', import.meta.url));

export default defineConfig(({ mode }) => {
  // Used by this config only. Nothing from .env is sent to the browser.
  const { API_PORT = '3000' } = loadEnv(mode, projectRoot, 'API_');

  return {
    plugins: [react()],
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      proxy: Object.fromEntries(['/health', '/imports'].map((path) => [path, `http://127.0.0.1:${API_PORT}`])),
    },
  };
});
