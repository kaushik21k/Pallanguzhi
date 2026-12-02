import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const base = process.env.PALLANGUZHI_QA_URL || "http://127.0.0.1:3012";
const out = path.join(process.cwd(), "artifacts", "manga-splash-qa");
fs.mkdirSync(out, { recursive: true });
const baseline = path.join(process.cwd(), "artifacts", "e2e", "e2e-home-1366x650.png");
if (fs.existsSync(baseline)) fs.copyFileSync(baseline, path.join(out, "before-home-1366x650.png"));
const viewports = [
  { width: 1920, height: 1080 },
  { width: 1600, height: 900 },
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
  { width: 1280, height: 720 },
];
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: viewports[3], reducedMotion: "no-preference" });
const page = await context.newPage();
page.setDefaultNavigationTimeout(120000);
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.goto(base, { waitUntil: "domcontentloaded" });
await page.locator('.cinematic-intro[data-intro-ready="true"]').waitFor({ state: "visible", timeout: 20000 });
await page.waitForFunction(() => {
  const title = document.querySelector(".intro-title");
  const portrait = document.querySelector(".intro-portrait");
  return Number(title && getComputedStyle(title).opacity) > 0.9 && Number(portrait && getComputedStyle(portrait).opacity) > 0.9;
}, null, { timeout: 15000 });
await page.screenshot({ path: path.join(out, "intro-sequence-1366x768.png") });
await page.getByRole("button", { name: /skip intro/i }).click();
await page.locator(".hero").waitFor({ state: "visible" });
for (const viewport of viewports) {
  await page.setViewportSize(viewport);
  await page.waitForTimeout(180);
  await page.screenshot({ path: path.join(out, `after-home-${viewport.width}x${viewport.height}.png`) });
}
const dialogueToggle = page.getByRole("button", { name: /disable character dialogue/i });
await dialogueToggle.click();
if (await page.locator(".home-speech").count() !== 0) throw new Error("Dialogue did not hide from the home screen");
await page.getByRole("button", { name: /enable character dialogue/i }).click();
if (await page.locator(".home-speech").count() !== 1) throw new Error("Dialogue did not return to the home screen");
await page.getByRole("button", { name: "Easy", exact: true }).click();
await page.locator(".game-speech .manga-bubble").waitFor({ state: "visible" });
await page.getByRole("button", { name: "Fast", exact: true }).click();
await page.locator('button[data-pit="0"]').click();
await page.waitForFunction(() => /(Nalla|clever|capture|victory|Hmm|Gotcha)/i.test(document.querySelector(".game-speech .manga-bubble")?.textContent || ""), null, { timeout: 10000 });
await page.screenshot({ path: path.join(out, "move-dialogue-1280x720.png") });
await page.waitForFunction(() => (document.querySelector(".game-speech .manga-bubble")?.textContent || "").includes("Hmm"), null, { timeout: 15000 });
await page.screenshot({ path: path.join(out, "ai-thinking-dialogue-1280x720.png") });
await page.getByRole("button", { name: /leave table/i }).click();
await page.locator(".hero").waitFor({ state: "visible" });
if (await page.locator(".cinematic-intro").count() !== 0) throw new Error("The intro replayed after returning to the menu");
const reducedContext = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: "reduce" });
const reduced = await reducedContext.newPage();
reduced.setDefaultNavigationTimeout(120000);
await reduced.goto(base, { waitUntil: "domcontentloaded" });
await reduced.locator(".cinematic-intro").waitFor({ state: "detached", timeout: 5000 });
if (await reduced.locator(".cinematic-intro").count() !== 0) throw new Error("Reduced-motion preference did not bypass the intro");
await reduced.screenshot({ path: path.join(out, "reduced-motion-home-1366x768.png") });
await reducedContext.close();
await context.close();
await browser.close();
if (errors.length) throw new Error(`Browser errors: ${errors.join(" | ")}`);
console.log(`QA passed. Screenshots saved to ${out}`);
