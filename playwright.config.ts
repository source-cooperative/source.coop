import { defineConfig } from "@playwright/test";

// Runs against Storybook rather than the app: stories already render a
// component in isolation with its server actions mocked, and the app needs
// DynamoDB and Ory. A separate port so a Storybook someone has open on 6006 is
// never reused or restarted.
const PORT = 6106;

export default defineConfig({
  testDir: "./e2e",
  use: { baseURL: `http://localhost:${PORT}` },
  webServer: {
    command: `npx storybook dev -p ${PORT} --no-open --ci`,
    url: `http://localhost:${PORT}/iframe.html`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
