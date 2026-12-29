// PORT=5174 node --import tsx priority-preview.mjs
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, preset, encodeRun } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  hasTouch: true,
  viewport: { width: 1360, height: 800 },
});
page.setDefaultTimeout(25000);
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
const click = (op) =>
  page
    .locator('[data-op="' + op + '"]:visible')
    .first()
    .click();
const control = (name) => page.getByRole("button", { name, exact: true });
const open = async () => {
  await click("town");
  await click("findResident:0");
};
const shot = async (name) => {
  await page.screenshot({ path: "/tmp/priority-" + name + ".png" });
  if (await page.locator(".priority-list").isVisible())
    assert.ok(
      await page
        .locator("dialog[open]")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      name + " fits width",
    );
};
const player = () =>
  page.evaluate((key) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[key]).world.players[0];
  }, activeKey);
const wait = async (check) => {
  const until = Date.now() + 90000;
  while (Date.now() < until) {
    const p = await player();
    if (check(p.residents[0], p)) return p;
    await page.waitForTimeout(75);
  }
  throw Error("Timeout waiting for " + check);
};
const list = () =>
  page
    .locator(".priority-list li")
    .evaluateAll((rows) => rows.map((r) => r.dataset.priority));
async function drag(selector, destination, after = false, touch = false) {
  // Worker status redraws can replace buttons between animation frames.
  // Scroll and measure the source and destination together.
  const client = touch ? await page.context().newCDPSession(page) : null;
  const [a,b] = await page.locator('dialog[open][data-panel="town"]').evaluate(async (modal,[key,dest]) => {
    await Promise.allSettled(modal.getAnimations().map(animation=>animation.finished));
    const source=modal.querySelector(key);
    source.scrollIntoView({block:"center"});
    return [source,modal.querySelector('[data-priority="'+dest+'"]')].map(el=>el.getBoundingClientRect().toJSON());
  },[selector,destination]);
  const x = a.x + a.width * 0.38,
    y = a.y + a.height / 2;
  const endX = b.x + 50,
    endY = b.y + (after ? b.height - 5 : 5);
  if (client) {
    const point = (type, x, y) =>
      client.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x, y }],
      });
    await point("touchStart", x, y);
    await point("touchMove", x, y - 16);
    await point("touchMove", endX, endY);
    await point("touchEnd");
    await client.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(endX, endY, { steps: 5 });
    await page.locator(".priority-ghost").waitFor();
    if (selector.includes("job:build")) await shot("add");
    await page.mouse.up();
  }
}
try {
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5173) + "/?playtest=priorities",
  );
  await open();
  assert.deepEqual(await list(), ["food"]);
  const choose = name => page.locator('[data-priority-choice="'+name+'"]');
  const choice = page.locator(".priority-choice[open]");
  const closed = () => choice.waitFor({state:"hidden"});
  await page.locator('[data-op="job:build"]').tap();
  assert.equal(await choose("replace").innerText(), "Replace Forager");
  await choose("add").tap();
  await closed();
  assert.deepEqual(await list(), ["food","build"]);
  await click("job:stone");
  await choose("replace").click();
  assert.deepEqual(await list(), ["food","build"]);
  await choose("slot-1").click();
  await closed();
  assert.deepEqual(await list(), ["food","stone"]);
  await click("job:build");
  await choose("replace").click();
  await page.keyboard.press("Escape");
  await choose("cancel").click();
  await closed();
  assert.deepEqual(await list(), ["food","stone"]);
  await control("Remove Stone").click();
  await click("job:build");
  await choose("replace").click();
  await closed();
  assert.deepEqual(await list(), ["build"]);
  await click("job:food");
  await choose("replace").click();
  await closed();
  assert.deepEqual(await list(), ["food"]);
  await drag('[data-op="job:build"]', "food");
  await wait((r) => r.job === "food");
  await page.locator('[data-priority="food"].is-active').waitFor();
  assert.deepEqual(await list(), ["build", "food"]);
  await shot("fallback");
  await drag('[data-priority="food"]', "build");
  assert.deepEqual(await list(), ["food", "build"]);
  await control("Move Forager down").click();
  assert.deepEqual(await list(), ["build", "food"]);
  await page.locator('[data-op="job:stone"]').press("Shift+Enter");
  await control("Remove Forager").click();
  await wait((r) => r.job === "idle" && !r.cargo);
  assert.deepEqual(await list(), ["build", "stone"]);
  await shot("waiting");
  await click("townPage:roster");
  assert.equal(
    await page.locator('[data-metric="unassigned"] b').textContent(),
    "0",
  );
  assert.equal(
    await page.locator('[data-metric="available"] b').textContent(),
    "0",
  );
  assert.equal(await page.locator(".priority-count").textContent(), "–/2");
  await page.reload();
  await open();
  assert.deepEqual(await list(), ["build", "stone"]);
  await drag('[data-op="job:food"]', "stone", true, true);
  assert.deepEqual(await list(), ["build", "stone", "food"]);
  await control("Remove Stone").click();
  await wait((r) => r.job === "food");
  await page.setViewportSize({ width: 375, height: 740 });
  await shot("mobile");
  await page.setViewportSize({ width: 1360, height: 800 });
  await click("close");
  await click("build");
  await click("place:weaver");
  // Viewport changes can shift the rack under the first test point. Pick
  // the first accepted site and still verify Fern builds it from supplies.
  for (const [x,y] of [[610,330],[550,490],[950,460],[805,525]]) {
    await page.mouse.click(x,y);
    if ((await player()).projects.some(j=>j.kind==="weaver")) break;
  }
  await wait(
    (r, p) => r.job === "build" && p.projects.some((j) => j.kind === "weaver"),
  );
  await shot("building");
  const done = await wait(
    (r, p) => r.job === "food" && p.buildings.some((b) => b.kind === "weaver"),
  );
  assert.deepEqual(done.residents[0].priorities, ["build", "food"]);
  assert.equal(done.storage.wood, 0);
  assert.equal(done.storage.fiber, 0);
  await open();
  await page.locator('[data-priority="food"].is-active').waitFor();
  await control("Clear priorities for Fern").click();
  assert.deepEqual(await list(), []);
  await click("job:food");
  assert.deepEqual(await list(), ["food"]);
  await control("Remove Forager").click();
  assert.equal((await player()).residents[0].job, "idle");
  assert.deepEqual(await list(), []);
  const full = preset("priorities");
  const worker = full.world.players[0];
  worker.storage.food = 200;
  worker.residents[0].cargo = { kind: "food", amount: 2 };
  await page.addInitScript(
    ([key, raw]) => localStorage.setItem(key, raw),
    [activeKey, encodeRun(full)],
  );
  await page.reload();
  await page.locator("#places .resident .storage-warning").first().waitFor();
  const badge=page.locator("#places .resident .storage-warning").first();
  const marker=badge.locator("xpath=ancestor::button[1]");
  assert.equal(await marker.innerText(),"");
  assert.match(await marker.getAttribute("aria-label"),/Fern.*Needs storage space/);
  await marker.hover();
  await page.locator("#control-tip:popover-open").filter({hasText:/Fern.*Needs storage space/}).waitFor();
  await shot("storage-map");
  await click("town");
  await page.locator(".roll-entry .storage-warning").first().waitFor();
  await click("findResident:0");
  await page.locator(".person-head .storage-warning").waitFor();
  await shot("storage");
  assert.deepEqual(errors, []);
  console.log(
    "Mouse, touch and keyboard priorities, waiting, reload, mobile layout, construction, return to foraging, single jobs and storage warnings passed.",
  );
} catch (error) {
  await shot("error");
  const p = await player();
  console.error(
    JSON.stringify({
      worker: p.residents[0],
      sites: p.projects,
      buildings: p.buildings.map((b) => b.kind),
    }),
  );
  throw error;
} finally {
  await browser.close();
}
