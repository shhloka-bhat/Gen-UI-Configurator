import { defineConfig } from "@playwright/test";
export default defineConfig({
  workers: 1,
  timeout: 60000,
  use: {
    channel: "chrome",
    baseURL: "http://127.0.0.1:3087",
    viewport: { width: 1440, height: 1000 },
  },
});
