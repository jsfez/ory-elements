// Copyright © 2026 Smooth Code
// SPDX-License-Identifier: Apache-2.0

import { defineConfig, devices } from "@playwright/test"
import { fileURLToPath } from "node:url"

const repoRoot = fileURLToPath(new URL("..", import.meta.url))
const port = Number(process.env.ARGOS_PORT ?? 6103)
const staticDir = "packages/elements-react/storybook-static"

export default defineConfig({
  testDir: ".",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.ARGOS_TOKEN || process.env.CI ? [["@argos-ci/playwright/reporter"], ["line"]] : "line",
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${port}`,
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: `python3 -m http.server ${port} -d ${staticDir}`,
    cwd: repoRoot,
    url: `http://localhost:${port}/iframe.html`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
