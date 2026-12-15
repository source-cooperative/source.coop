import { defineConfig } from "@playwright/test";

// Runs against a static Storybook build, not the app, which needs DynamoDB and
// Ory: the specs read its index.json to make one test per story. `npm run
// test:e2e` builds first. Port 6106 so a Storybook open on 6006 is never reused.
const PORT = 6106;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Real-keyboard timing can flake on a loaded runner; one retry separates that
  // from a real failure, and a trace says which it was.
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  webServer: {
    command: `npx vite preview --outDir storybook-static --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/iframe.html`,
    reuseExistingServer: !process.env.CI,
  },
});
