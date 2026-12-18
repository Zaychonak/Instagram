import { defineConfig } from "vite";
export default defineConfig({
  server: {
    proxy: {
      "/api/fast": "http://127.0.0.1:8001",
      "/api/v1": "http://127.0.0.1:8001",
      "/api": "http://127.0.0.1:18081",
      "/media": "http://127.0.0.1:18081",
    },
  },
});
