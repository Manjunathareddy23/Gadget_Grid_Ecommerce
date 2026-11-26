import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const api = env.VITE_API_TARGET || 'http://127.0.0.1:8081';
  const proxy = {
    '/api': { target: api, changeOrigin: true },
    '/uploads': { target: api, changeOrigin: true },
    '/gemini': {
      target: 'https://generativelanguage.googleapis.com',
      changeOrigin: true,
      rewrite: (p) => p.replace(/^\/gemini/, ''),
      headers: { 'x-goog-api-key': env.GEMINI_API_KEY || '' },
    },
  };
  return { plugins: [react()], server: { proxy }, preview: { proxy } };
});