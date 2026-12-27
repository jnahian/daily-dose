import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: {
    proxy: {
      // The admin panel and contact form post to the bot's Express server
      // during local dev.
      "/api": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },
      // Scripts docs content and the auth-trigger route are served by the
      // bot's Express server behind Basic Auth (see src/app.js); proxy them
      // during local development so the browser's auth prompt works.
      "/scripts/data.json": "http://localhost:3000",
      "/scripts/auth": "http://localhost:3000",
      // MCP Slack sign-in and OAuth callbacks (see src/app.js) sit outside
      // /api. The "^" makes this a RegExp key: it matches /mcp/* but not the
      // SPA's own /mcp-tokens route.
      "^/mcp/": "http://localhost:3000",
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "react-vendor": ["react", "react-dom", "react-router"],
          "animation-vendor": [
            "framer-motion",
            "lottie-web",
            "@lordicon/react",
          ],
        },
      },
    },
  },
});
