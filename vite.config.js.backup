import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import professionalPlanDevApi from './src/server/professionalPlanDevApi.js';

export default defineConfig({
  plugins: [react(), professionalPlanDevApi()],
  server: {
    allowedHosts: true,
  },
});
