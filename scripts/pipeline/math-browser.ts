import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";
import { demoTracks } from "../../src/pipeline/questions/math/generate.ts";
import { mathPage } from "../../src/pipeline/questions/math/page.ts";

async function submit(page: Page, value: string) {
  await page.fill("#answer", value);
  await page.press("#answer", "Enter");
}

async function collision(page: Page) {
  await submit(page, "1/0");
  assert(await page.locator(".error").isVisible());
  await submit(page, "8");
  const choices = page.locator(".choice");
  assert.equal(await choices.count(), 2);
  await choices.first().click();
  assert.match((await page.textContent("#panel")) ?? "", /opposite operation/u);
  await submit(page, "8");
  await submit(page, "x = 4");
  await page.click("#panel .primary");
  assert.equal((await page.textContent("#total")) ?? "", "1 solved");
}

async function work(page: Page) {
  await page.getByText("Check my work").click();
  await page.fill("#work", "2x=8\nx=8\nx=4");
  await page.getByText("Check my lines").click();
  assert.match((await page.textContent(".work-feedback")) ?? "", /Line 2.*checks out/u);
  await page.fill("#work", "x+2=6\nx=4");
  await page.getByText("Check my lines").click();
  assert.match((await page.textContent("#panel")) ?? "", /worked it out/u);
}

async function mobile(page: Page) {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.selectOption("#mobile", "3");
  await submit(page, "2/5");
  await page.locator(".choice").click();
  assert.match((await page.textContent("#panel")) ?? "", /same size/u);
  for (const answer of ["6", "3", "2", "10/12"]) await submit(page, answer);
  assert.match((await page.textContent("#panel")) ?? "", /worked it out/u);
  await page.selectOption("#mobile", "2");
  await submit(page, "987654");
  assert.match((await page.textContent("#panel")) ?? "", /one step at a time/u);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
}

async function solveAll(page: Page) {
  for (const [i, t] of demoTracks().entries()) {
    await page.locator(".skill").nth(i).click();
    for (const q of t.problems) {
      await submit(page, q.answer);
      await page.click("#panel .primary");
    }
    assert.match((await page.textContent("#panel")) ?? "", /12 solved independently/u);
  }
  assert.equal((await page.textContent("#total")) ?? "", "108 solved");
  await page.getByText("Practice again").click();
  assert(await page.locator("#answer").isVisible());
}

const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
);
try {
  const errors: string[] = [];
  for (const test of [collision, work, mobile, solveAll]) {
    const page = await browser.newPage({ offline: true });
    page.setDefaultTimeout(4000);
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setContent(mathPage(demoTracks()));
    await test(page);
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log("Offline browser checks passed.");
} finally {
  await browser.close();
}
