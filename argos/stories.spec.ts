// Copyright © 2026 Smooth Code
// SPDX-License-Identifier: Apache-2.0

import { test } from "@playwright/test"
import { argosScreenshot } from "@argos-ci/playwright"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

type StoryEntry = {
  id: string
  title: string
  name: string
  type: string
}

const indexPath = fileURLToPath(
  new URL(
    "../packages/elements-react/storybook-static/index.json",
    import.meta.url,
  ),
)

const index = JSON.parse(readFileSync(indexPath, "utf-8")) as {
  entries: Record<string, StoryEntry>
}

const stories = Object.values(index.entries).filter((e) => e.type === "story")

const only = process.env.ARGOS_ONLY

test.describe.configure({ mode: "parallel" })

for (const story of stories) {
  if (only && !story.id.includes(only)) continue

  test(story.id, async ({ page }) => {
    await page.goto(
      `/iframe.html?id=${encodeURIComponent(story.id)}&viewMode=story`,
    )

    // Read the story's own Chromatic parameters at runtime and honor the
    // same opt-out keys Chromatic reads (`disableSnapshot` and `disable`).
    // The preview exposes the active renders as an array; match by id. Fully
    // defensive: if the API shape changes we treat the story as enabled.
    const chromatic = await page
      .evaluate((id) => {
        try {
          const preview = (window as any).__STORYBOOK_PREVIEW__
          const renders = preview?.storyRenders ?? []
          const render =
            renders.find((r: any) => r?.id === id || r?.story?.id === id) ??
            renders[renders.length - 1]
          return render?.story?.parameters?.chromatic ?? null
        } catch {
          return null
        }
      }, story.id)
      .catch(() => null)

    test.skip(
      !!(chromatic && (chromatic.disableSnapshot || chromatic.disable)),
      "chromatic snapshot disabled for this story",
    )

    const root = page.locator("#storybook-root")
    await root.waitFor({ state: "attached" })

    // A rendered card has non-zero height. An empty DOM is perfectly stable,
    // so wait for real content before measuring anything.
    await page.waitForFunction(() => {
      const el = document.querySelector("#storybook-root")
      return !!el && (el as HTMLElement).getBoundingClientRect().height > 0
    })

    // Web fonts change text metrics; wait for them before capturing.
    await page.evaluate(() => document.fonts.ready)

    // Settle loop: wait until the markup stops changing (2 identical samples).
    await page.waitForFunction(
      () => {
        const el = document.querySelector("#storybook-root")
        if (!el) return false
        const html = el.innerHTML
        const w = window as any
        const prev = w.__argosPrevHtml
        w.__argosPrevHtml = html
        return prev === html
      },
      undefined,
      { polling: 250, timeout: 10_000 },
    )

    // If anything is still aria-busy at this point, it is the story's intended
    // state, not a load in flight, so do not wait on it.
    const staysBusy = await page.evaluate(
      () => document.querySelector('[aria-busy="true"]') !== null,
    )

    await argosScreenshot(page, story.id, {
      element: "#storybook-root",
      stabilize: { waitForAriaBusy: !staysBusy },
    })
  })
}
