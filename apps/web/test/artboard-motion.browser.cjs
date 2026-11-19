const assert = require("node:assert/strict");
const { chromium } = require("@playwright/test");

async function animationState(page) {
  return page.evaluate(() => {
    const animations = document.getAnimations().filter((animation) =>
      animation.effect?.getTiming().iterations === Infinity &&
      animation.effect.target?.closest(".artboard-platform-page"),
    );
    return {
      running: animations.filter((animation) => animation.playState === "running").length,
      paused: animations.filter((animation) => animation.playState === "paused").length,
      offscreenRunning: animations.filter((animation) =>
        animation.playState === "running" &&
        animation.effect.target.closest('[data-ab-motion-active="false"]'),
      ).length,
    };
  });
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => sessionStorage.setItem("artboard-intro-seen-v1", "1"));
    await page.goto(`${process.env.ARTBOARD_WEB_URL || "http://localhost:3000"}/artboard`, { waitUntil: "domcontentloaded" });
    await page.locator(".artboard-entry-guard").waitFor({ state: "hidden", timeout: 30000 });

    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      for (const selector of ["#hero", "#discipline", "#hero"]) {
        await page.locator(selector).scrollIntoViewIfNeeded();
        await page.waitForFunction((selector) => document.querySelector(selector)?.dataset.abMotionActive === "true", selector);
        await page.waitForTimeout(250);
        const state = await animationState(page);
        assert.equal(state.offscreenRunning, 0, `${width}px ${selector}: offscreen animations must pause`);
        assert(state.running > 0, `${width}px ${selector}: visible animations must resume`);
        assert(state.paused > 0);
      }
      assert.equal(await page.locator("#discipline li svg").count(), 25);
      assert.equal(await page.locator("#discipline img").count(), 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    }

    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    assert.equal((await animationState(page)).running, 0, "A hidden tab must pause all homepage animation");
    await page.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    assert((await animationState(page)).running > 0, "Returning to the tab must resume visible animation");
    assert.deepEqual(errors, []);
    console.log("Passed: offscreen pause, viewport re-entry, hidden tab, mobile layout, all 25 icons and no runtime errors.");
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
