// PORT=5174 node --import tsx theme-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const context = await browser.newContext({
  viewport: { width: 1340, height: 835 },
  timezoneId: "America/Winnipeg",
  colorScheme: "dark",
  reducedMotion: "reduce",
});
const page = await context.newPage();
const errors = [];
const warnings = new Set();
const url =
  "http://127.0.0.1:" +
  (process.env.PORT || 5174) +
  "/?playtest=social-meeting";
const key = "amberstory.theme.v1";
const op = (id) =>
  page
    .locator('[data-op="' + id + '"]:visible')
    .first()
    .click();
const settings = async () => { await op("settings"); await page.locator("[data-settings-tab=preferences]").click(); };
const select = page.locator("#theme");
const mode = (resolved, preference) =>
  page.waitForFunction(
    ([resolved, preference]) =>
      document.documentElement.dataset.mode === resolved &&
      document.documentElement.dataset.theme === preference,
    [resolved, preference],
  );
const prefs = () =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const tick = () =>
  page.evaluate((k) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[k]).world.t;
  }, activeKey);
page.setDefaultTimeout(25000);
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
  if (r.status() >= 400 && r.request().method() === "GET") errors.push(r.url());
});

// Compare text to its actual backing pixels, including gradients and overlays.
// Only sample exposed, enabled UI text. Keep the normal screenshot for review.
async function contrast(screen) {
  const pixels = await page.screenshot({
    style:
      "body * { -webkit-text-fill-color: transparent !important; text-shadow: none !important }",
  });
  const report = await page.evaluate(async (png) => {
    const image = new Image();
    image.src = "data:image/png;base64," + png;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    const luminance = (rgb) =>
      rgb
        .slice(0, 3)
        .map((n) => n / 255)
        .map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4))
        .reduce((a, n, i) => a + n * [0.2126, 0.7152, 0.0722][i], 0);
    const scope =
      document.querySelector("dialog[open]") ?? document.querySelector("#ui");
    const result = { scanned: 0, low: [] };
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      const el = t.parentElement;
      if (
        !el ||
        !t.textContent.trim() ||
        el.closest(":disabled,option,svg,#places")
      )
        continue;
      const style = getComputedStyle(el);
      if (style.visibility !== "visible" || style.opacity !== "1") continue;
      const range = document.createRange();
      range.selectNodeContents(t);
      const rect = range.getClientRects()[0];
      if (!rect || rect.width < 8) continue;
      const x = Math.floor(rect.x + rect.width / 2),
        y = Math.floor(rect.y + rect.height / 2);
      if (!el.contains(document.elementFromPoint(x, y))) continue;
      const bg = [...ctx.getImageData(x, y, 1, 1).data].slice(0, 3);
      ctx.fillStyle = style.color;
      ctx.fillRect(x, y, 1, 1);
      const fg = [...ctx.getImageData(x, y, 1, 1).data].slice(0, 3);
      const a = luminance(fg),
        b = luminance(bg);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const size = parseFloat(style.fontSize);
      const goal =
        size >= 24 || (size >= 18.67 && Number(style.fontWeight) >= 700)
          ? 3
          : 4.5;
      result.scanned++;
      if (ratio < goal)
        result.low.push(
          t.textContent.trim().slice(0, 28) +
            " " +
            ratio.toFixed(2) +
            " " +
            fg.join(",") +
            " on " +
            bg.join(","),
        );
    }
    return result;
  }, pixels.toString("base64"));
  assert.ok(report.scanned > 0, "No readable samples for " + screen);
  for (const issue of report.low) warnings.add(screen + " " + issue);
  console.log(
    screen,
    report.scanned,
    "text samples,",
    report.low.length,
    "for visual review",
  );
}
async function shot(name, audit = true) {
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  await page.screenshot({
    path: "/tmp/amber-theme-" + name + ".jpg",
    quality: 90,
  });
  assert.ok(
    await page.evaluate(() => {
      const d = document.querySelector("dialog[open]");
      return !d || d.scrollWidth <= d.clientWidth + 1;
    }),
    "Horizontal overflow on " + name,
  );
  if (audit) await contrast(name);
}

try {
  await page.addInitScript((prefix) => {
    localStorage["maple.world.7"] ??= "campaign";
    localStorage[prefix + "theme"] ??= "checkpoint";
  }, namedPrefix);
  // Local noon and a dark OS must give a light game when no preference exists.
  await page.clock.setFixedTime(new Date("2026-01-15T18:00:00Z"));
  await page.goto(url);
  await page.locator("#playtest-bar").waitFor();
  const initial = await tick();
  await mode("light", "auto");
  await settings();
  assert.equal(await select.inputValue(), "auto");
  assert.equal(await page.locator("#theme-light").inputValue(), "07:00");
  assert.equal(await page.locator("#theme-dark").inputValue(), "19:00");
  // Wake at the night boundary, then return to noon. Neither operation
  // touches the paused simulation clock.
  await page.clock.setFixedTime(new Date("2026-01-16T01:00:00Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await mode("dark", "auto");
  await page.clock.setFixedTime(new Date("2026-01-15T18:00:00Z"));
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await mode("light", "auto");
  const moving = () =>
    page
      .locator(".settings-box")
      .first()
      .evaluate((el) =>
        getComputedStyle(el)
          .transitionDuration.split(",")
          .some((v) => parseFloat(v) > 0),
      );
  assert.equal(await moving(), false);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  assert.equal(await moving(), true);
  await page.locator("#theme-motion").uncheck();
  assert.equal(await moving(), false);
  await page.locator("#theme-dark").fill("07:00");
  await page.locator("#theme-dark").blur();
  assert.equal(await page.locator("#theme-dark").inputValue(), "19:00");
  assert.equal((await prefs()).dark, "19:00");
  await page.locator("#theme-dark").fill("11:30");
  await page.locator("#theme-dark").blur();
  await mode("dark", "auto");
  await select.selectOption("system");
  await mode("dark", "system");
  await page.emulateMedia({ colorScheme: "light" });
  await mode("light", "system");
  await select.selectOption("dark");
  await mode("dark", "dark");
  assert.equal((await prefs()).motion, false);
  await page.reload();
  await page.locator("#playtest-bar").waitFor();
  await mode("dark", "dark");
  await settings();
  assert.equal(await select.inputValue(), "dark");
  await select.selectOption("auto");
  assert.equal(await page.locator("#theme-dark").inputValue(), "11:30");
  await mode("dark", "auto");
  await page.locator("#theme-dark").fill("19:00");
  await page.locator("#theme-dark").blur();
  await mode("light", "auto");
  for (const theme of ["light", "dark"]) {
    await select.selectOption(theme);
    await mode(theme, theme);
    await select.scrollIntoViewIfNeeded();
    await shot(theme + "-settings");
    await page.setViewportSize({ width: 390, height: 800 });
    await select.scrollIntoViewIfNeeded();
    await shot(theme + "-settings-phone", false);
    await page.setViewportSize({ width: 1340, height: 835 });
    await op("closeSettings");
    await shot(theme + "-hud");
    await op("inventory");
    await op("crafting");
    await shot(theme + "-craft");
    await op("catalog");
    await shot(theme + "-catalog");
    await page.setViewportSize({ width: 390, height: 800 });
    await shot(theme + "-catalog-phone", false);
    await page.setViewportSize({ width: 1340, height: 835 });
    await op("close");
    await op("town");
    await shot(theme + "-town");
    await op("close");
    await op("diplomacy");
    await op("socialTab:people");
    await shot(theme + "-relationships");
    await op("close");
    await settings();
  }
  assert.equal(
    await tick(),
    initial,
    "Changing the UI must not advance a paused world",
  );
  assert.deepEqual(
    await page.evaluate(
      (prefix) => [
        localStorage["maple.world.7"],
        localStorage[prefix + "theme"],
      ],
      namedPrefix,
    ),
    ["campaign", "checkpoint"],
  );
  // Baseline light meters retain colored fills and outlined labels.
  // Keep their measured values visible without failing the dark regression.
  assert.deepEqual(
    [...warnings].filter((item) => item.startsWith("dark-")),
    [],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Theme switching, local schedule, persistence, system changes, layouts and save isolation passed.",
  );
} finally {
  for (const issue of warnings) console.warn("Contrast:", issue);
  await browser.close();
}
