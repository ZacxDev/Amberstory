import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix, preset, encodeRun } from "./playtest.ts";
import { dayTicks, daylightTicks } from "./clock.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [];
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest";
async function load(scenario, t, hasTouch = false) {
  const page = await browser.newPage({
    viewport: hasTouch
      ? { width: 390, height: 812 }
      : { width: 998, height: 767 },
    hasTouch,
  });
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.setDefaultTimeout(30000);
  const run = preset(scenario);
  const p = run.world.players[0];
  if (t != null) run.world.t = t;
  run.paused = false;
  if (scenario === "recruitment") {
    p.discoveries.push("Outskirts.meetfarm");
    p.xp = 74;
    p.townXP = 67;
    p.equipped.ranged = "bow";
    p.arrow = 35;
    p.weaponMode = "auto";
  }
  await page.addInitScript(
    ([key, raw, named]) => {
      localStorage[key] = raw;
      localStorage["maple.world.7"] = "preserved";
      localStorage[named + "saved"] = "preserved";
      localStorage["maple.diagnostics"] = "off";
      localStorage["amberstory.theme.v1"] = JSON.stringify({
        theme: innerWidth < 500 ? "dark" : "light",
      });
      const timer = window.setInterval;
      window.setInterval = (fn, n, ...args) => {
        if (n === 50) {
          window.step = fn;
          return 0;
        }
        return timer(fn, n, ...args);
      };
      window.__PIXI_APP_INIT__ = (app) => (window.stage = app.stage);
    },
    [activeKey, encodeRun(run), namedPrefix],
  );
  await page.goto(url);
  await page.locator("#character-info strong").waitFor();
  return page;
}
async function shot(page, name) {
  await page.screenshot({
    path: "/tmp/amber-hud-" + name + ".jpg",
    quality: 92,
  });
}
try {
  const page = await load("recruitment", daylightTicks / 2);
  const $ = (s) => page.locator(s);
  await shot(page, "desktop");
  assert.equal(
    await $(
      "#tools,[data-op=home],#moves b,.profile [data-vitals] small",
    ).count(),
    0,
  );
  assert.equal(await $(".profile #player-xp").count(), 1);
  assert.equal(await $(".profile [data-vitals] svg").count(), 3);
  assert.equal(await $("#town-xp").innerText(), "1");
  assert.equal(await $("#playtest-bar").innerText(), "");
  const weapon = $("#moves [data-secondary=toggleWeapon]");
  const pictures = () =>
    weapon
      .locator("img")
      .evaluateAll((imgs) => imgs.map((img) => img.getAttribute("src")));
  const auto = await pictures();
  assert.equal(auto.length, 2);
  for (const [mode, i] of [
    ["ranged", 1],
    ["melee", 0],
  ]) {
    await weapon.click();
    await page.evaluate(() => {
      window.step();
      window.step();
    });
    await page.waitForFunction(
      (mode) =>
        document.querySelector("#moves [data-secondary=toggleWeapon]").dataset
          .weapon === mode,
      mode,
    );
    assert.deepEqual(await pictures(), [auto[i]]);
  }
  assert.match(await $("#world-clock").innerText(), /^Day \d+$/);
  for (const label of ["Health", "Hunger", "Rest"]) {
    await $('[data-vitals][aria-label="' + label + '"]').hover();
    await $("#control-tip:visible")
      .filter({ hasText: label + " · " })
      .waitFor();
    assert.match(await $("#control-tip").innerText(), /\d+ \/ 100/);
  }
  await page.mouse.move(528, 410);
  await page.mouse.wheel(0, -100);
  await page.waitForFunction(() => Number(localStorage["maple.zoom"]) > 1);
  const zoom = () => page.evaluate(() => localStorage["maple.zoom"]);
  const level = await zoom();
  await $("#quest-tracker > summary").hover();
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(100);
  assert.equal(await zoom(), level);
  await $("header [data-op=settings]").click();
  await $('[data-op="adjustZoom:reset"]').click();
  assert.equal(await zoom(), "1");
  await page.keyboard.press("Escape");
  await $("#playtest-bar button").click();
  await $("#playtest-menu .test-controls strong").waitFor();
  await $("#playtest-menu h2 button").click();
  for (const [key, x, y] of [
    ["quest", 700, 115],
    ["recruitment", 350, 150],
  ]) {
    const panel = $("#" + key + "-tracker");
    const initial = await panel.evaluate((el) => el.open);
    const rect = await panel.locator(":scope > summary").boundingBox();
    assert.ok(rect, key);
    await page.mouse.move(rect.x + 40, rect.y + 13);
    await page.mouse.down();
    await page.mouse.move(x, y, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(160);
    assert.equal(await panel.evaluate((el) => el.open), initial);
    assert.ok(
      Math.abs(
        (await panel.locator(":scope > summary").boundingBox()).x - (x - 40),
      ) < 3,
    );
  }
  await shot(page, "dragged");
  await $("#quest-tracker > summary").focus();
  await page.keyboard.press("Shift+Home");
  assert.equal(await $("#quest-tracker.detached").count(), 0);
  await $("#world-clock button").first().click();
  await $(".calendar-banner").waitFor();
  await page.keyboard.press("Escape");
  assert.equal(
    await page.evaluate((k) => localStorage[k + "saved"], namedPrefix),
    "preserved",
  );
  assert.equal(
    await page.evaluate(() => localStorage["maple.world.7"]),
    "preserved",
  );
  await page.close();
  const phone = await load(
    "recruitment",
    daylightTicks + (dayTicks - daylightTicks) / 2,
    true,
  );
  await phone.locator("#world-clock .night").waitFor();
  await shot(phone, "mobile");
  const [card, quest] = await Promise.all(
    ["header .profile", "#quest-tracker"].map((s) =>
      phone.locator(s).boundingBox(),
    ),
  );
  assert.ok(quest.y > card.y + card.height);
  await phone.locator("#playtest-bar button").tap();
  await phone.locator("#playtest-menu").waitFor();
  await phone.locator("#playtest-menu h2 button").tap();
  const bounds = await phone.locator("#quest-tracker > summary").boundingBox();
  const cdp = await phone.context().newCDPSession(phone);
  for (const [type, x, y] of [
    ["touchStart", bounds.x + 25, bounds.y + 16],
    ["touchMove", 135, 215],
    ["touchMove", 155, 225],
    ["touchEnd", 0, 0],
  ]) {
    await cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: x ? [{ x, y }] : [],
    });
  }
  await phone.locator("#quest-tracker.detached[open]").waitFor();
  await phone.close();
  const field = await load("dressing-large");
  const marker = field.locator(".harvest-marker").first();
  await marker.waitFor();
  await field.keyboard.down("d");
  const points = await field.evaluate(async () => {
    const observations = [];
    for (let i = 0; i < 18; i++) {
      window.step();
      await new Promise(requestAnimationFrame);
      const body = stage.getChildByLabel("rest-body0", true);
      const box = document
        .querySelector(".harvest-marker")
        .getBoundingClientRect();
      const center = body.getGlobalPosition();
      observations.push([
        box.x + box.width / 2 - center.x,
        box.bottom - center.y,
        box.x,
      ]);
    }
    return observations;
  });
  await field.keyboard.up("d");
  assert.ok(
    Math.abs(points[0][2] - points.at(-1)[2]) > 1,
    JSON.stringify(points),
  );
  for (const axis of [0, 1])
    assert.ok(
      points.every((p) => Math.abs(p[axis] - points[0][axis]) < 0.15),
      JSON.stringify(points),
    );
  await shot(field, "harvest");
  await field.close();
  assert.deepEqual(errors, []);
  console.log(
    "HUD, tooltips, zoom, playtest, drags, calendar, touch and camera alignment passed.",
  );
} finally {
  await browser.close();
}
