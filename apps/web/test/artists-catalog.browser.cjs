const assert = require("node:assert/strict");
const { chromium, expect } = require("@playwright/test");

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    // Interaction timing must not depend on availability of legacy external image hosts.
    await page.route('**/*', route => route.request().resourceType() === 'image'
      ? route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><rect width="400" height="500" fill="#dadeeb"/></svg>' })
      : route.continue());
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error" && /hydration|Invalid DOM|Updating a style|React/i.test(message.text())) errors.push(message.text());
    });
    await page.goto(`${process.env.ARTBOARD_WEB_URL || "http://localhost:3000"}/umjetnici`, { waitUntil: "domcontentloaded" });
    const cards = page.locator('[class*="artistGrid"] > article');
    await cards.first().waitFor();
    await page.waitForFunction(() => document.querySelector("#stats strong")?.textContent !== "0+");
    await page.waitForTimeout(1000);
    assert.equal(await page.locator('#stats strong').count(), 1);
    assert.equal(await page.locator('#stats a img').count(), 3);
    const initialPortraits = await page.locator('#stats a').evaluateAll(items => items.map(e => e.getAttribute('href')));
    assert.equal(new Set(initialPortraits).size, 3, 'The preview contains three different artists');
    assert.equal(await page.locator('#stats strong').evaluate(e => getComputedStyle(e).backgroundImage), 'none');
    const portraits = await page.locator('#stats a').evaluateAll(items => items.map(e => ({ x: e.getBoundingClientRect().x, right: e.getBoundingClientRect().right, radius: getComputedStyle(e).borderRadius })));
    assert(portraits.every(p => p.radius === '50%'));
    assert(portraits[1].x < portraits[0].right && portraits[2].x < portraits[1].right);
    for (let index = 0; index < 3; index++) {
      const portrait = page.locator('#stats a').nth(index);
      const originalWidth = await portrait.evaluate(e => e.offsetWidth);
      await portrait.hover();
      await expect.poll(() => portrait.evaluate(e => e.getBoundingClientRect().width)).toBeGreaterThan(originalWidth * 1.1);
      assert.equal(await portrait.evaluate(e => getComputedStyle(e).zIndex), '2');
    }
    await page.mouse.move(1, 500);
    const steps = page.locator('#pridruzi ol > li');
    for (let index = 0; index < 3; index++) {
      const step = steps.nth(index), icon = step.locator('.ab-ui-icon');
      await step.locator('strong').hover();
      await expect.poll(() => icon.evaluate(e => getComputedStyle(e).backgroundColor)).toBe('rgb(40, 42, 47)');
      assert.equal(await icon.evaluate(e => getComputedStyle(e).color), 'rgb(255, 255, 255)');
      assert.notEqual(await icon.evaluate(e => getComputedStyle(e).boxShadow), 'none');
    }
    assert.equal(await page.locator('#pridruzi [class*="ctaPanel"]').evaluate(e => getComputedStyle(e).backgroundColor), 'rgb(247, 247, 249)');
    assert.equal(await page.locator('#pridruzi h2').evaluate(e => getComputedStyle(e).color), 'rgb(40, 42, 47)');
    assert((await page.locator('[data-artboard-footer]').evaluate(e => getComputedStyle(e).backgroundImage)).includes('radial-gradient'));
    assert.equal(await cards.count(), 12);
    assert.equal(await page.locator('[class*="heroArtistCard"], [class*="workCount"]').count(), 0);
    assert.equal(await cards.locator('.ab-cv').count(), 0, "Alternate images load on interaction only");

    const card = cards.first();
    await card.hover();
    await card.locator('.ab-cv').nth(1).waitFor({ state: "attached" });
    assert(await card.locator('.ab-cv').count() > 1, "Public test data needs an artist with multiple works");
    await page.waitForFunction(() => {
      const active = document.querySelector('.artboard-artist-catalog .ab-cv.on');
      return active && active !== active.parentElement.querySelector('.ab-cv');
    });
    await card.screenshot({ path: ".tmp/visual-refresh/artists-card-hover.png", caret: "initial" });
    await page.mouse.move(1, 500);
    assert.equal(await card.locator('.ab-cv').count(), 0);

    await card.locator("a").focus();
    await page.waitForTimeout(1050);
    assert.match(await card.locator('.ab-cv').nth(1).getAttribute("class"), /\bon\b/);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const paused = await card.locator('.ab-cv.on').getAttribute("src");
    await page.waitForTimeout(1100);
    assert.equal(await card.locator('.ab-cv.on').getAttribute("src"), paused);
    await page.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const reduced = await card.locator('.ab-cv.on').getAttribute("src");
    await page.waitForTimeout(1100);
    assert.equal(await card.locator('.ab-cv.on').getAttribute("src"), reduced);
    await page.locator("#hq").focus();

    const firstName = await cards.first().locator("h2").getAttribute("title");
    await page.locator("#hq").fill(firstName);
    assert.equal(await cards.count(), 1);
    assert.equal(await cards.first().locator("h2").getAttribute("title"), firstName);
    await page.locator("#hq").fill("no-matching-artist-12345");
    assert.equal(await cards.count(), 0);
    await page.locator('[class*="emptyState"] button').click();
    assert.equal(await cards.count(), 12);
    await page.locator('select').nth(1).selectOption("name-desc");
    assert.notEqual(await cards.first().locator("h2").getAttribute("title"), firstName);
    await page.locator('select').nth(1).selectOption("name-asc");
    await page.locator('[class*="paginationBlock"] > button').click();
    assert.equal(await cards.count(), 24);
    const city = page.locator("select").first();
    const cityValue = await city.locator('option').nth(1).getAttribute("value");
    await city.selectOption(cityValue);
    for (const location of await page.locator('[class*="artistMeta"] > span:first-child').allTextContents()) assert.equal(location, cityValue);
    await city.selectOption("");
    const discipline = page.locator('[class*="disciplineFilters"] button').filter({ hasText: /^\s*Slikarstvo\s*$/ });
    await discipline.hover();
    assert((await discipline.evaluate(e => getComputedStyle(e).backgroundImage)).includes('linear-gradient'), 'Unselected hover retains the gradient outline');
    await discipline.click();
    assert.equal(await discipline.getAttribute("aria-pressed"), "true");
    assert(await discipline.evaluate(e => e.matches(':hover')), 'The pointer stays over the newly selected filter');
    await expect.poll(() => discipline.evaluate(e => getComputedStyle(e).backgroundColor)).toBe('rgb(40, 42, 47)');
    assert.equal(await discipline.evaluate(e => getComputedStyle(e).backgroundImage), 'none', 'Hover cannot cover the selected fill');
    assert.equal(await discipline.evaluate(e => getComputedStyle(e).color), 'rgb(255, 255, 255)');
    await discipline.focus();
    assert.equal(await discipline.evaluate(e => getComputedStyle(e).backgroundImage), 'none', 'Keyboard focus keeps the selected state');
    assert.deepEqual(await page.locator('#stats a').evaluateAll(items => items.map(e => e.getAttribute('href'))), initialPortraits, 'Filtering does not reshuffle the preview');
    assert(await cards.count() > 0);
    for (const item of await cards.locator('.artboard-community__disciplines').all()) assert.match(await item.getAttribute('title'), /slikarstvo/i);
    await page.locator('[class*="disciplineFilters"] button').first().click();

    const reference = await browser.newPage({ reducedMotion: "reduce" });
    await reference.addInitScript(() => sessionStorage.setItem("artboard-intro-seen-v1", "1"));
    await reference.goto(`${process.env.ARTBOARD_WEB_URL || "http://localhost:3000"}/artboard`, { waitUntil: "domcontentloaded" });
    await reference.locator("#discipline li").first().waitFor({ state: "attached" });
    const referenceIcons = await reference.locator("#discipline li").evaluateAll((items) => items.map((item) => ({ label: item.textContent.trim(), icon: item.querySelector("svg").innerHTML })));
    assert.equal(referenceIcons.length, 25);
    for (let index = 0; index < referenceIcons.length; index++) {
      const button = page.locator('[class*="disciplineFilters"] button').nth(index + 1);
      assert.equal((await button.textContent()).trim(), referenceIcons[index].label);
      assert.equal(await button.locator("svg").innerHTML(), referenceIcons[index].icon);
    }
    await reference.close();

    for (const width of [1920, 1440, 900, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      const layout = await page.evaluate(() => {
        const heading = document.querySelector("h1");
        const range = document.createRange();
        range.selectNodeContents(heading);
        const tops = [...range.getClientRects()].filter((rect) => rect.width > 1).map((rect) => Math.round(rect.top));
        const lines = tops.reduce((lines, top) => lines.some((line) => Math.abs(line - top) < 8) ? lines : [...lines, top], []);
        const name = document.querySelector('.artboard-artist-catalog h2');
        const discipline = document.querySelector('.artboard-artist-catalog .artboard-community__disciplines');
        return { overflow: document.documentElement.scrollWidth > innerWidth + 1, lines: lines.length, nameLines: name.children.length, weight: getComputedStyle(name).fontWeight, disciplineWeight: getComputedStyle(discipline).fontWeight };
      });
      assert.equal(layout.overflow, false, `${width}px overflow`);
      assert(layout.lines >= 2 && layout.lines <= (width === 320 ? 4 : 2), `${width}px hero heading wraps within its responsive width`);
      assert.equal(layout.nameLines, 2);
      assert.equal(layout.weight, "700");
      assert.equal(layout.disciplineWeight, "500");
    }
    assert.deepEqual(errors, []);
    console.log("Passed: portrait hover stacking, stable random preview during filtering, whole-card icon hover, selected-filter hover/focus, slideshow, search, sorting, pagination, all 25 discipline icons, six responsive widths and no runtime errors.");
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
