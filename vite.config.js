import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import professionalPlanDevApi from './src/server/professionalPlanDevApi.js';
import frameaiExplainerDevApi from './src/server/frameaiExplainerDevApi.js';

export default defineConfig({
plugins: [react(), professionalPlanDevApi(), frameaiExplainerDevApi()],
server: {
host: '0.0.0.0',
allowedHosts: true,
proxy: {
'/studio': {
target: 'http://127.0.0.1:5175',
changeOrigin: true,
ws: true,
},
},
},
});
