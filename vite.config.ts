import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: 'assets',
  worker: { format: 'es' },
  optimizeDeps: { include: ['@mediapipe/tasks-vision'] },
});
