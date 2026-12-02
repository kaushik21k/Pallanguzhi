import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const base = "http://127.0.0.1:3015";
const out = path.join(process.cwd(), "artifacts", "visual-qa");
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 980 }, deviceScaleFactor: 1 });
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Two players on one device/i }).click();
  await page.locator("canvas").waitFor();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(out, "desktop-board.png"), fullPage: true });
  for (const [label, button] of [["manjadi", "Manjadi"], ["puli-kottai", "Puli Kottai"], ["sozhi", "Sozhi"]]) {
    const selector = page.getByRole("button", { name: new RegExp(button, "i") });
    if (await selector.count()) await selector.first().click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(out, `seeds-${label}.png`), fullPage: true });
  }
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(out, "mobile-landscape.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(out, "mobile-portrait.png"), fullPage: true });
  const dimensions = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
  if (dimensions.document > dimensions.viewport) throw new Error(`Horizontal overflow: ${JSON.stringify(dimensions)}`);
  await page.setViewportSize({ width: 1440, height: 980 });
  await page.getByRole("button", { name: /Normal/i }).click().catch(() => {});
  const pits = page.locator("button.pit:not(:disabled)");
  await pits.first().click();
  await page.waitForTimeout(550);
  await page.screenshot({ path: path.join(out, "move-after-sow.png"), fullPage: true });
  console.log(`visual screenshots refreshed; mobile dimensions ${JSON.stringify(dimensions)}`);
} finally {
  await browser.close();
}
