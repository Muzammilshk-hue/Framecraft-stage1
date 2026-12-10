import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/studio/",
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 5175,
    strictPort: true,
  },
  preview: {
    host: "0.0.0.0",
    port: 4175,
    strictPort: true,
  },
  build: {
    outDir: "../dist/studio",
    emptyOutDir: true,
  },
});
