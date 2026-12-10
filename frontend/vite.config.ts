import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  return {
    plugins: [react(), tailwindcss()],
    server: {
      // Same path shape as Firebase Hosting: /api/** reaches the API unchanged.
      proxy: { "/api": env.API_PROXY_TARGET || "http://localhost:8000" },
    },
  };
});
