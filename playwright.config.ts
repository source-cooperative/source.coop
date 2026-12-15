import { defineConfig } from "@playwright/test";

// Runs against a static Storybook build rather than the app: stories already
// render a component in isolation with its server actions mocked, and the app
// needs DynamoDB and Ory. A build rather than `storybook dev` because the specs
// read its index.json to make one test per story, and because a built story
// loads in tens of milliseconds where the dev server compiles it on demand.
// `npm run test:e2e` builds first. A separate port so a Storybook someone has
// open on 6006 is never reused or restarted.
const PORT = 6106;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  use: { baseURL: `http://localhost:${PORT}` },
  webServer: {
    command: `npx vite preview --outDir storybook-static --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/iframe.html`,
    reuseExistingServer: !process.env.CI,
  },
});
