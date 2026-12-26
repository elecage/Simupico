import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "./",
  worker: { format: "es" },
  // MicroPython and the circuit are built outside web/.
  server: { fs: { allow: [".."] } },
  build: { chunkSizeWarningLimit: 1200 },
});
