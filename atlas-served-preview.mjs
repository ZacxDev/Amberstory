// The Atlas as the game serves it, opened from Settings in a separate profile.
// ATLAS_DISCUSS_URL='https://study.example/#amberstory/{id}/ask' TANGENT_WEB_URL=https://tangent.example/app PORT=5195 npm start
// PORT=5195 node atlas-served-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";

const url = "http://127.0.0.1:" + (process.env.PORT || 5174);
const browser = await chromium.launch({ executablePath: chromePath(), args: ["--enable-unsafe-swiftshader"] });
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 1360, height: 860 } });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url + "/?playtest=fresh");
  await page.locator("#playtest-bar").waitFor();
  await page.locator('[data-op="settings"]:visible').first().click();
  const link = page.getByRole("link", { name: "Atlas" });
  await link.waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "/tmp/atlas-settings.png" });
  await link.click();
  await page.frameLocator("#atlas-dialog iframe").locator("#views button").first().waitFor();
  const [atlas] = await Promise.all([context.waitForEvent("page"), page.locator("#atlas-dialog a").click()]);
  await page.locator('#atlas-dialog [aria-label="Close Atlas"]').click();
  atlas.on("pageerror", (e) => errors.push(e.message));
  atlas.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await atlas.getByRole("heading", { name: /Amberstory/ }).waitFor({ timeout: 20000 });
  const reload = atlas.locator("#atlas-served button");
  // A rebuild takes minutes. Wait for one only when asked.
  if (process.env.EXPECT_UPDATE) {
    await atlas.screenshot({ path: "/tmp/atlas-updating.png" });
    await reload.waitFor({ timeout: 400000 });
    await reload.click();
    await atlas.waitForLoadState();
    assert.equal((await (await context.request.get(url + "/atlas/status")).json()).state, "current");
  }
  await atlas.getByRole("tab", { name: /Sources/ }).or(atlas.getByRole("button", { name: /^Sources/ })).first().click();
  const discuss = atlas.locator('main [data-desk="discuss"], main .claim-discuss');
  await atlas.locator(".claim-card").first().waitFor();
  const found = await discuss.count();
  console.log(found ? "Discuss links on this page: " + found + " · " + ((await discuss.first().getAttribute("href")) ?? "in the side panel") : "No discuss address set");
  if (process.env.EXPECT_DISCUSS) assert.equal(found, await atlas.locator(".claim-card").count());
  const tangent = atlas.locator("main .claim-card a.claim-tangent");
  const linked = await tangent.count();
  console.log(linked ? "Review in Tangent links on this page: " + linked + " · " + (await tangent.first().getAttribute("href")) : "No Tangent address set");
  if (process.env.EXPECT_TANGENT) assert.equal(linked, await atlas.locator(".claim-card").count());
  await atlas.screenshot({ path: "/tmp/atlas-sources.png" });
  await page.setViewportSize({ width: 390, height: 760 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: "/tmp/atlas-settings-phone.png" });
  assert.deepEqual(errors, []);
  console.log("Settings link, served Atlas and updates passed.");
} finally {
  await browser.close();
}
