import preact from "@preact/preset-vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [preact()],
  // Percorsi relativi: servono alla WebView di Capacitor.
  base: "./",
  server: {
    host: true,
    // In sviluppo l'app parla con il servizio locale (cd ../servizio && npm run dev).
    proxy: { "/api": { target: "http://localhost:8787", rewrite: (p) => p.replace(/^\/api/, "") } },
  },
});
