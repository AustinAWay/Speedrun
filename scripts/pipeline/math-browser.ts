import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";
import { demoTracks } from "../../src/pipeline/questions/math/generate.ts";
import { mathPage } from "../../src/pipeline/questions/math/page.ts";

async function submit(page: Page, value: string, field = "#answer") {
  await page.fill(field, value);
  await page.press(field, "Enter");
}
async function own(page: Page, problem: string, steps: string) {
  await page.click("#own");
  await page.fill("#given", problem);
  await page.fill("#attempt", steps);
  await page.click(".custom button");
}
async function skill(page: Page, n: number) {
  await page.click("#browse");
  await page.locator(".skill").nth(n).click();
}
async function read(page: Page, selector: string) {
  return (await page.textContent(selector)) ?? "";
}

async function collision(page: Page) {
  await submit(page, "1/0");
  assert.match(await read(page, "#coach"), /notation/u);
  await submit(page, "8");
  assert.equal(await page.locator(".route").count(), 3);
  await page.click('[aria-label="Next path"]');
  assert.match(await read(page, ".pager"), /Path 2 of 3/u);
  await page.click(".probe");
  assert.match(await read(page, "#coach"), /2x \+ 4 = 14/u);
  await submit(page, "10", "#probe");
  assert.equal(await page.locator(".route").count(), 1);
  await page.click(".route");
  assert.match(await read(page, "#coach"), /Divide 8 by 2/u);
  assert.match(await read(page, "#work"), /2x = 8/u);
  await submit(page, "4");
  assert.match(await read(page, "#coach"), /Correct/u);
  await page.click("#progress-button");
  assert.match(await read(page, "#body"), /0 independent · 1 with help/u);
}

async function work(page: Page) {
  await submit(page, "2x=8\nx=8\nx=4");
  assert.match(await read(page, "#coach"), /Line 2.*Divide 8 by 2/u);
  assert.equal(await page.inputValue("#answer"), "x=8\nx=4");
  await page.reload();
  assert.match(await read(page, "#coach"), /Line 2/u);
  await page.click('[aria-label="Edit line 1"]');
  assert.equal(await page.inputValue("#answer"), "2x=8\nx=8\nx=4");
  await submit(page, "x + 2 = 6");
  assert.equal(await page.locator(".checked").count(), 1);
  await submit(page, "8");
  assert.match(await read(page, "#coach"), /subtract 2/u);
  await page.click("#skip");
  for (let i = 1; i < 12; i++) await page.click("#skip");
  assert.match(await read(page, "#coach"), /subtract 2/u);
  await submit(page, "4=x");
  assert(await page.locator("#next").isVisible());
  await page.click("#next");
  await page.fill("#answer", "partial draft");
  await skill(page, 1);
  await skill(page, 0);
  assert.equal(await page.inputValue("#answer"), "partial draft");
  await page.click("#progress-button");
  await page.click("#body .danger");
  await page.click("#body .danger");
  assert.equal(await read(page, "#total"), "My progress");
}

async function custom(page: Page) {
  await own(page, "3(x - 2) + 5 = 2x + 9", "6");
  assert.match(await read(page, "#model"), /x = 6/u);
  assert.match(await read(page, "#model"), /3x − 2/u);
  await page.click(".route");
  assert.match(await read(page, "#coach"), /Multiply both terms/u);
  await submit(page, "6", "#repair");
  assert.match(await read(page, ".mini"), /once more/u);
  await submit(page, "−6", "#repair");
  assert.match(await read(page, "#work"), /3x − 6/u);
  await submit(page, "x-1 = 9\n10");
  assert.match(await read(page, "#coach"), /x = 10/u);
  await page.click("#next");
  const expression = await read(page, "#problem .math");
  assert.notEqual(expression, "3(x − 2) + 5 = 2x + 9");
  await page.reload();
  assert.equal(await read(page, "#problem .math"), expression);
  await own(page, "x*x=9", "");
  assert.match(await read(page, ".warning"), /linear/u);
  await page.click("#close");
  await own(page, "5(2x-3)+1=3x+7", "10x−14=3x+7\n7x−14=7\n7x=−7\nx=−1");
  assert.match(await read(page, "#coach"), /Line 3/u);
  await submit(page, "21", "#repair");
  assert.equal(await page.inputValue("#answer"), "x=−1");
  await submit(page, "3");
  assert(await page.locator("#next").isVisible());
}

async function noStorage(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get: () => {
        throw new Error("Unavailable");
      },
    });
  });
  await page.reload();
  assert.match(await read(page, "#saved"), /tab only/u);
  await submit(page, "2x=8");
  await page.click(".hint");
  assert.match(await read(page, "#coach"), /Divide/u);
  await page.click(".hint");
  await page.click(".hint");
  assert.match(await read(page, "#coach"), /Worked solution/u);
  await submit(page, "4");
  await page.click("#progress-button");
  assert.match(await read(page, "#body"), /1 solutions viewed/u);
}

async function models(page: Page) {
  const control = page.locator('#model input[type="range"]');
  await control.press("ArrowRight");
  await control.press("ArrowRight");
  assert.match(await read(page, ".reading"), /x = 2.*8 ≠ 12/u);
  await control.press("ArrowRight");
  await control.press("ArrowRight");
  assert.match(await read(page, ".reading"), /12 = 12/u);
  await submit(page, "4");
  assert.match(await read(page, "#coach"), /on your own/u);
  await skill(page, 3);
  await page.click("#model .test");
  assert.match(await read(page, "#model"), /equal-size pieces/u);
  await submit(page, "2/5");
  await page.click(".route");
  await submit(page, "6", "#repair");
  await submit(page, "3/6+2/6\n10/12");
  assert.match(await read(page, "#coach"), /5\/6/u);
  await skill(page, 5);
  await page.click("#model .test");
  assert.match(await read(page, "#model"), /dark area/u);
  await skill(page, 6);
  await control.press("ArrowRight");
  assert.match(await read(page, ".reading"), /1 ×/u);
  await skill(page, 7);
  await control.press("ArrowRight");
  assert.match(await read(page, ".reading"), /of 100/u);
  await skill(page, 8);
  await page.locator(".options button").nth(1).click();
  assert.match(await read(page, ".reading"), /Multiply first/u);
}

async function mobile(page: Page) {
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await own(page, "(1/2+1/3)*15", "6");
    assert(await page.locator(".route").isVisible());
    await page.click(".route");
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await submit(page, "25/2");
    assert(await page.locator("#next").isVisible());
  }
}

async function solveAll(page: Page) {
  for (const [i, t] of demoTracks().entries()) {
    await skill(page, i);
    for (const q of t.problems) {
      await submit(page, q.answer);
      await page.click("#next");
    }
    assert.match(await read(page, "#problem"), /12 independent/u);
  }
  assert.equal(await read(page, "#total"), "108 solved");
  await page.getByText("New problems").click();
  assert(await page.locator("#answer").isVisible());
  const fresh = await read(page, "#problem");
  await page.reload();
  assert.equal(await read(page, "#problem"), fresh);
}

const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
);
try {
  const html = await mathPage(demoTracks(), true);
  const errors: string[] = [];
  for (const test of [collision, work, custom, noStorage, models, mobile, solveAll]) {
    const page = await browser.newPage({ offline: true, reducedMotion: "reduce" });
    page.setDefaultTimeout(6000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (route) => {
      if (route.request().url() !== "https://student.test/")
        errors.push("Unexpected network request");
      return route.fulfill({ contentType: "text/html", body: html });
    });
    await page.goto("https://student.test/");
    await test(page);
    await page.close();
    console.log(`Passed ${test.name}`);
  }
  assert.deepEqual(errors, []);
  console.log("Offline browser checks passed.");
} finally {
  await browser.close();
}
