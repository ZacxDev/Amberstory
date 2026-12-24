import {place} from "./geography.ts";
// PORT=5174 node --import tsx contacts-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, preset, encodeRun } from "./playtest.ts";
import { doors } from "./world.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(30000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest";
const click = (op) =>
  page
    .locator('[data-op="' + op + '"]:visible')
    .first()
    .click();
const shot = (name) =>
  page.screenshot({ path: "/tmp/contacts-" + name + ".png" });
try {
  await page.goto(url + "=loot");
  const quest = page.locator("#quest-tracker");
  const recruits = page.locator("#recruitment-tracker");
  const foldQuest = quest.locator(":scope > summary svg:last-child");
  const foldRecruits = recruits.locator(":scope > summary");
  const status = async (q, r) => {
    assert.equal(await quest.locator("button").isVisible(), q);
    assert.equal(await recruits.locator("button").first().isVisible(), r);
  };
  await foldQuest.waitFor();
  assert.equal(await recruits.isVisible(), false);
  await click("questlog");
  assert.equal(await page.locator("[data-contact]").count(), 0);
  await click("close");
  const reed = page
    .locator("#places .door:visible")
    .filter({ hasText: "Reed" });
  await reed.waitFor();
  await shot("path");
  await reed.click();
  const talk = page.locator(".invitation");
  await talk.waitFor();
  await shot("reed");
  const requirements = await talk.locator("li").allTextContents();
  assert.equal(requirements.length, 3);
  await click("viewRecruitment:reed");
  const card = page.locator('[data-contact="reed"]');
  await card.waitFor();
  assert.deepEqual(await card.locator("li").allTextContents(), requirements);
  assert.equal(await card.locator('[data-op^="recruit:"]').count(), 0);
  await shot("journal");
  await click("close");
  await status(true, true);
  const list = recruits.locator(".checklist > span");
  assert.deepEqual(
    await list.allTextContents(),
    requirements.map((t) => t.replace(/^[○✓]/, "")),
  );
  await shot("trackers");
  await foldQuest.click();
  await status(false, true);
  await click("questlog:reed");
  await card.waitFor();
  await click("close");
  await foldRecruits.click();
  await status(false, false);
  await shot("folded");
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto(url);
  await foldQuest.waitFor();
  await foldRecruits.waitFor();
  await status(false, false);
  await quest.locator(":scope > summary").press("Enter");
  await status(true, false);
  await foldRecruits.press("Space");
  await status(true, true);
  await shot("trackers-phone");
  const reedBox = await reed.boundingBox(),
    trackerBox = await recruits.boundingBox();
  assert.ok(
    reedBox.x >= trackerBox.x + trackerBox.width ||
      reedBox.y >= trackerBox.y + trackerBox.height,
    "Reed’s name clears the expanded tracker",
  );
  assert.ok(
    await recruits.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await click("questlog");
  await card.scrollIntoViewIfNeeded();
  await shot("phone");
  assert.ok(
    await page
      .locator("dialog[open]")
      .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  );
  assert.deepEqual(await card.locator("li").allTextContents(), requirements);
  await page.setViewportSize({ width: 1360, height: 800 });
  for (const destination of ["Deepwood", "Crossroads"]) {
    const run = preset("loot"),
      p = run.world.players[0];
    const exit = doors(p).find((d) => d.kind === destination);
    p.x = exit.x - 155;
    p.y = exit.y;
    await page.evaluate(
      ([key, data]) =>
        window.addEventListener(
          "pagehide",
          () => localStorage.setItem(key, data),
          { once: true },
        ),
      [activeKey, encodeRun(run)],
    );
    await page.reload();
    const path = page
      .locator("#places .door:visible")
      .filter({ hasText: place(destination) });
    await path.waitFor();
    await shot(destination);
    await path.click();
    await page
      .locator("header")
      .getByText(place(destination), { exact: true })
      .waitFor();
  }
  const many = preset("loot");
  const hero = many.world.players[0];
  hero.food = 6;
  hero.questHistory.explore = 10;
  hero.discoveries.push(
    "Outskirts.meetfarm",
    "Outskirts.meetforge",
    "Crossroads.meetmarket",
    "Deepwood.meettower",
  );
  await page.evaluate(
    ([key, data]) =>
      window.addEventListener(
        "pagehide",
        () => localStorage.setItem(key, data),
        { once: true },
      ),
    [activeKey, encodeRun(many)],
  );
  await page.setViewportSize({ width: 375, height: 740 });
  await page.reload();
  await recruits.locator("button").last().waitFor();
  assert.equal(await recruits.locator("button").count(), 5);
  const toggle = async (id) => page.locator(id + " > summary").click();
  const state = async (id) => page.locator(id).evaluate((el) => el.open);
  await toggle("#recruitment-tracker [data-entry=invite-reed]");
  assert.equal(
    await state("#recruitment-tracker [data-entry=invite-reed]"),
    false,
  );
  assert.equal(
    await state("#recruitment-tracker [data-entry=invite-farm]"),
    true,
  );
  await shot("many");
  assert.ok((await recruits.locator(".done").count()) >= 4);
  await click("questlog:tower");
  await page.locator('[data-contact="tower"]').waitFor();
  await toggle("dialog [data-entry=invite-farm]");
  assert.equal(await state("dialog [data-entry=invite-reed]"), true);
  await shot("journal-many");
  await click("close");
  await foldRecruits.click();
  await status(true, false);
  await page.setViewportSize({ width: 1360, height: 800 });
  await page.goto(url + "=cart");
  await quest.locator("[data-entry=wagon]").waitFor();
  await toggle("#quest-tracker [data-entry=find-pip]");
  assert.equal(await state("#quest-tracker [data-entry=wagon]"), true);
  await shot("sidequests");
  await click("sideQuest:wagon");
  await toggle("dialog [data-entry=wagon]");
  assert.equal(await state("dialog [data-entry=find-pip]"), true);
  await shot("journal-sidequests");
  assert.deepEqual(errors, []);
  console.log(
    "Reed, multiple invitations and side quests, journal persistence, mobile and both Outskirts paths passed.",
  );
} catch (e) {
  await shot("error");
  console.log((await page.locator("body").innerText()).slice(0, 650), errors);
  throw e;
} finally {
  await browser.close();
}
