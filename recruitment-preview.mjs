// Exercise recruitment and home assignment in an isolated solo browser profile.
import {holdHarvest} from "./hold-preview-helper.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
import { site, world } from "./world.ts";
import { withTools } from "./tool-fixture.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(30000);
const control = (op) => page.locator('[data-op="' + op + '"]').first();
const marker = (label) =>
  page.locator("#places").getByText(label, { exact: true });
const state = () =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage["maple.world.7"]).players[0];
  });
async function loadFixture(fixture) {
  await page.evaluate(
    (w) =>
      window.addEventListener(
        "pagehide",
        () => {
          localStorage["maple.world.7"] = JSON.stringify(w);
        },
        { once: true },
      ),
    fixture,
  );
  await page.reload();
  await page.locator('aside button[data-op="questlog"]').first().waitFor();
}
try {
  const w = world(),
    p = w.players[0];
  withTools(p);
  Object.assign(p, {
    x: 280,
    y: 145,
    customized: true,
    arrival: 1,
    nextSite: 3,
  });
  p.buildings.push(
    { ...site("tent", 0, -90), uid: 1 },
    { ...site("tent", -200, -35), uid: 2 },
  );
  await page.addInitScript((w) => {
    if (!localStorage["maple.world.7"])
      localStorage["maple.world.7"] = JSON.stringify(w);
  }, w);
  await page.goto("http://127.0.0.1:" + (process.env.PORT || 5173));
  await marker("Fern · Settler").click();
  await control("welcome").waitFor();
  assert.ok(await control("welcome").isDisabled());
  assert.equal(await page.locator(".invitation-checks li.missing").count(), 1);
  await page.screenshot({ path: "/tmp/fern-missing.png" });
  await control("close").click();
  await holdHarvest(page,marker("Gather food"),"food");
  await marker("Pick up food").click();
  await page
    .locator("#places .quest-target:visible")
    .filter({ hasText: /^Fern ·/ })
    .click();
  await control("welcome").waitFor();
  assert.equal(await page.locator(".invitation-checks li.missing").count(), 0);
  const before = await state();
  assert.ok(before.food >= 3);
  await page.screenshot({ path: "/tmp/fern-ready.png" });
  await control("welcome").click();
  await page.locator('footer .quest-next[data-op="town"]').waitFor();
  const after = await state();
  assert.equal(after.workers, 1);
  assert.equal(after.food, before.food - 3);
  const [fern] = after.residents;
  assert.equal(fern.name, "Fern");
  assert.ok([1, 2].includes(fern.home));
  await control("town").click();
  await control("findResident:" + fern.id).click();
  await control("homes:" + fern.id).click();
  const dest = fern.home === 1 ? 2 : 1;
  await control("moveHome:" + dest + ":" + fern.id).click();
  assert.equal((await state()).residents[0].home, dest);
  await control("locateHome:" + dest).click();
  await page
    .locator('.home-locator[data-home-uid="' + dest + '"]:visible')
    .waitFor();
  const town = await state();
  assert.equal(town.policy, "manual");
  await page.screenshot({ path: "/tmp/fern-town.png" });
  await page.reload();
  await page.locator('aside button[data-op="questlog"]').first().waitFor();
  const saved = await state();
  assert.equal(saved.residents[0].home, dest);
  assert.equal(saved.policy, "manual");
  assert.equal(saved.workers, 1);

  // An available hearth and a free bed must be in the same cottage.
  const forge = world(),
    owner = forge.players[0];
  withTools(owner);
  owner.questHistory.fletcher = -1;
  Object.assign(owner, {
    customized: true,
    zone: "Outskirts",
    x: 184,
    y: 110,
    workers: 1,
    job: "wood",
    food: 6,
    recruits: ["farm"],
  });
  owner.buildings.push(
    { ...site("tent", 0, -80), uid: 1 },
    {
      ...site("house", 180, 100),
      uid: 2,
      placed: [
        { index: 0, x: -312, y: 72, flip: false },
        { index: 0, x: -96, y: 72, flip: false },
      ],
    },
    {
      ...site("house", -180, 100),
      uid: 3,
      placed: [{ index: 1, x: 96, y: 72, flip: false }],
    },
  );
  await loadFixture(forge);
  await marker("Ember · Smith").click();
  await control("recruit:forge").waitFor();
  assert.ok(await control("recruit:forge").isDisabled());
  await page
    .locator('.invitation-checks li.missing [aria-label*="hearth"]')
    .waitFor();
  owner.buildings[1].placed.push({ index: 1, x: 360, y: 72, flip: false });
  await loadFixture(forge);
  await marker("Ember · Smith").click();
  await control("recruit:forge").click();
  const hired = await state();
  assert.equal(hired.food, 0);
  assert.equal(hired.residents.find((r) => r.specialty === "forge").home, 2);

  // Simulate a mature settlement without spending hours waiting on visitors.
  const large = world(),
    leader = large.players[0];
  withTools(leader);
  leader.tutorial.legacy = true;
  Object.assign(leader, {
    customized: true,
    workers: 200,
    job: "wood",
    arrival: 600,
  });
  leader.storage.food = 600;
  for (let i = 0; i < 12; i++) {
    leader.buildings.push({
      ...site("house", (i % 4) * 210 - 315, Math.floor(i / 4) * 180 - 180),
      uid: i + 1,
      level: 3,
      placed: [-300, -100, 100].map((x) => ({
        index: 0,
        flip: false,
        x,
        y: 48,
      })),
    });
  }
  await loadFixture(large);
  await page.locator('footer [data-op="town"]').click();
  await page
    .locator(".resident-overview")
    .locator('[data-metric="population"]')
    .waitFor();
  assert.equal(await page.locator(".roll-entry").count(), 6);
  await control("roster:1").click();
  await page.locator("#resident-6").waitFor();
  assert.equal(await page.locator('[data-op^="policy:"]').count(), 0);
  const governed = await state();
  assert.equal(governed.residents.length, 200);
  assert.ok(governed.residents.every((r) => r.home > 0));
  assert.equal(governed.policy, "manual");
  assert.equal(
    await page.locator(".roll-entry .home-level").first().innerText(),
    "3",
  );
  assert.ok((await page.locator("#places .resident:visible").count()) <= 9);
  await page.screenshot({ path: "/tmp/large-town.png" });
  assert.deepEqual(errors, []);
  console.log(
    "Fern's requirements, in-person invitation, home reassignment, reload, Ember’s cottage and a 200-resident manual roster passed.",
  );
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(-1400));
  await page.screenshot({ path: "/tmp/recruitment-error.png" });
  throw e;
} finally {
  await browser.close();
}
