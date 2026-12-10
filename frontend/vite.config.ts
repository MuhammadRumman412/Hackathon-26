import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  return {
    // Sub-path the site is served from, e.g. "/Hackathon-26/" for GitHub Pages.
    base: env.VITE_BASE || "/",
    plugins: [react(), tailwindcss()],
    server: {
      // Same path shape as Firebase Hosting: /api/** reaches the API unchanged.
      proxy: { "/api": env.API_PROXY_TARGET || "http://localhost:8000" },
    },
  };
});
