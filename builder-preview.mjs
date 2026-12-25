import { holdPart } from "./component-preview-helper.mjs";
import { chromePath } from "./scripts/browser.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { encodeRun, activeKey, preset } from "./playtest.ts";
import { command, tick } from "./world.ts";
import { grantKit } from "./armory.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1496, height: 1150 } });
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest";
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const click = async (op) =>
  page
    .locator('[data-op="' + op + '"]:visible')
    .first()
    .click();
const shot = async (name) => {
  await page.screenshot({ path: "/tmp/builder-" + name + ".png" });
  assert.ok(
    await page
      .locator("dialog")
      .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  );
};
const advance = (n) =>
  page.evaluate(
    ([n, k]) => {
      for (let i = 0; i < n; i++) window.tickGame();
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage[k]).world.players[0];
    },
    [n, activeKey],
  );
page.setDefaultTimeout(12000);
try {
  const run = preset("weaving"),
    w = run.world,
    p = w.players[0],
    r = p.residents[0];
  p.questHistory.forage = 3;
  r.job = "food";
  grantKit(p, "basket");
  r.kitLocks.tool = true;
  p.wood = 3;
  p.stone = 1;
  p.fiber = 2;
  p.projects.push({
    uid: p.nextSite++,
    x: 275,
    y: -104,
    kind: "tent",
    stage: 0,
    paid: { wood: 6 },
    progress: 0,
    scaled: true,
  });
  command(w, p, { op: "priorities", key: "build,food", i: r.id });
  tick(w);
  p.x = r.x;
  p.y = r.y;
  await page.addInitScript(
    ([k, data]) => {
      localStorage[k] ??= data;
      const original = window.setInterval;
      window.setInterval = (fn, ms, ...args) => {
        if (ms === 50) {
          window.tickGame = fn;
          return 0;
        }
        return original(fn, ms, ...args);
      };
    },
    [activeKey, encodeRun(run)],
  );
  await page.goto(url);
  await click("town");
  await click("findResident:" + r.id);
  await page
    .locator(".priority-list [data-priority=build]")
    .getByRole("img", { name: "Needs hammer" })
    .waitFor();
  await shot("blocked");
  await click("residentHelp");
  await page.locator('.resident-target [data-op="craftTool:hammer"]').waitFor();
  await shot("craft");
  for(const key of ["hammerHead","plantCord"]){await holdPart(page,"makeComponent:"+key+":1",()=>advance(62))}
  await holdPart(page,"craftTool:hammer",()=>advance(90));

  if (await page.locator('[data-op="close"]:visible').count())
    await click("close");
  await click("town");
  await click("findResident:" + r.id);
  await page.setViewportSize({ width: 390, height: 760 });
  if (await page.locator('[data-op="walkHammer"]').count()) {
    await click("walkHammer");
    await advance(80);
  }
  await page.locator('[data-op="giveHammer"]').waitFor();
  await shot("ready");
  await click("giveHammer");
  const next = await advance(350);
  assert.equal(next.residents[0].kit.tool.id, "basket");
  assert.ok(
    next.residents[0].personal.some(
      (s) => s?.id === "hammer" && s.tool.hp < 150,
    ),
  );
  assert.equal(next.projects[0].stage, 1);
  assert.equal(next.residents[0].job, "food");
  await shot("supply");
  // Replay the handoff eighteen ticks after nightfall.
  w.t = 24017;
  p.storage.food = 200;
  r.cargo = { kind: "food", amount: 2, foraged: true };
  tick(w);
  p.x = r.x;
  p.y = r.y;
  p.bag.push({ id: "hammer", amount: 1, tool: { hp: 150, reinforced: false } });
  await page.evaluate(
    ([key, data]) => {
      window.addEventListener(
        "pagehide",
        () => localStorage.setItem(key, data),
        { once: true },
      );
    },
    [activeKey, encodeRun(run)],
  );
  await page.setViewportSize({ width: 1496, height: 1150 });
  await page.reload();
  await click("town");
  await click("findResident:" + r.id);
  await page.locator(".person-head .storage-warning").waitFor();
  await page.getByText(/Morning shift starts in/).waitFor();
  await shot("rest-full");
  await click("giveHammer");
  const assigned = await advance(1);
  assert.equal(assigned.residents[0].job, "build");
  await page.getByText(/keep building while holding/).waitFor();
  assert.equal(assigned.residents[0].cargo.amount, 2);
  await shot("night");
  const built = await advance(290);
  assert.equal(built.projects[0].stage, 1);
  assert.match(built.residents[0].status, /Going home|Resting/);
  assert.equal(built.residents[0].cargo.amount, 2);
  await page.getByText(/Morning shift starts in/).waitFor();
  await shot("after-full");
  assert.deepEqual(errors, []);
  console.log(
    "Fern identified a missing hammer, accepted a spare, built the tent poles and resumed foraging with her basket.",
  );
} catch (e) {
  await page.screenshot({ path: "/tmp/builder-fail.png" });
  console.error(errors);
  throw e;
} finally {
  await browser.close();
}
