import { beginPart } from "../component-preview-helper.mjs";
import { preset } from "../playtest.ts";
import { chromePath } from "./browser.mjs";
// Exercise the built client in a clean browser without touching the user's
// server, diagnostics, saves or dist. All requests are fulfilled locally.
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve, extname } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "playwright";
import { build } from "vite";
import { world, player, site } from "../world.ts";
import { withTools } from "../tool-fixture.ts";
import { toolSlots } from "../equipment.ts";
import {
  approved,
  outputs,
  sheets,
  digest,
  root,
  sources,
  runtime,
  magick,
} from "./art.mjs";

const review = join(root, ".art-review");
mkdirSync(review, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), "maple-preview-"));
const out = (name) => join(review, name);
const sprites = [...outputs(sheets)];
const extras = readdirSync(runtime).filter(
  (n) =>
    n.endsWith(".webp") &&
    !sprites.includes(n) &&
    approved.originals[n] !== digest(join(runtime, n)),
);
const files = [...sprites, ...extras].map((n) => join(runtime, n));
const hashList = (paths) =>
  Object.fromEntries(
    paths.map((path) => [path.slice(root.length), digest(path)]),
  );
const sourceFiles = Object.keys(sheets).map((n) => join(sources, n));
writeFileSync(
  out("candidates.json"),
  JSON.stringify(hashList([...sourceFiles, ...files]), null, 2) + "\n",
);
magick(
  "montage",
  ...files,
  "-tile",
  "4x",
  "-geometry",
  "162x125+10+9",
  "-background",
  "#e8ebc6",
  "-depth",
  "8",
  out("sprites.png"),
);
magick(
  "montage",
  ...files,
  "-tile",
  "8x",
  "-geometry",
  "32x32+5+5",
  "-background",
  "#ffedc6",
  out("slots.png"),
);
magick(
  join(sources, "style-reference.png"),
  "-resize",
  "728x",
  join(sources, "equipment-reference.png"),
  "-background",
  "#e8ebc6",
  "-gravity",
  "center",
  "-append",
  out("original.png"),
);
magick(
  out("original.png"),
  out("sprites.png"),
  "-background",
  "#e8ebc6",
  "+append",
  out("compare.png"),
);
const poses = Object.values(sheets)
  .flat()
  .filter((row) => row.frame)
  .flatMap((row) => row.names.map((n) => join(runtime, n + ".webp")));
magick(
  "montage",
  ...poses,
  "-tile",
  "4x",
  "-geometry",
  "96x72+3+3",
  "-background",
  "#bcd791",
  out("poses.png"),
);
magick(
  out("poses.png"),
  "(",
  "+clone",
  "-flop",
  ")",
  "+append",
  out("facing.png"),
);
console.log("Review evidence:", review);

let browser;
try {
  await build({ root, logLevel: "error", build: { outDir: tmp } });
  const chrome = chromePath();
  browser = await chromium.launch({
    executablePath: chrome,
    args: ["--enable-unsafe-swiftshader"],
  });
  const errors = [];
  const mime = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".json": "application/json",
    ".css": "text/css",
    ".woff2": "font/woff2",
    ".webp": "image/webp",
  };
  async function open(name, w) {
    const page = await browser.newPage({
      viewport: { width: 1360, height: 800 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(15000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/game-events") return route.fulfill({ status: 204 });
      const file = resolve(
        tmp,
        "." + (pathname === "/" ? "/index.html" : pathname),
      );
      if (!file.startsWith(tmp + "/") || !existsSync(file)) {
        errors.push("Missing asset " + pathname);
        return route.abort();
      }
      return route.fulfill({ path: file, contentType: mime[extname(file)] });
    });
    await page.addInitScript((w) => {
      // This Vite-only build has no offline installation manifest.
      localStorage["amberstory.downloads.paused"] = "1";
      localStorage["maple.world.7"] = JSON.stringify(w);
      // Observe the renderer's bitmap sources, including the four tool thumbnails.
      const draw = CanvasRenderingContext2D.prototype.drawImage;
      window.painted = [];
      CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
        if (
          image instanceof HTMLImageElement &&
          (image.src.includes("/art/avatar-") ||
            image.src.includes("/art/kit-")) &&
          window.painted.length < 2000
        )
          window.painted.push([
            image.src.split("/").pop(),
            this.canvas.width,
            this.canvas.height,
          ]);
        return draw.call(this, image, ...args);
      };
    }, w);
    await page.goto("http://127.0.0.1:5174/");
    await page.locator('aside button[data-op="questlog"]').waitFor();
    await page.waitForFunction(() => performance.getEntriesByName("amberstory:avatar-restored").length > 0);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: out(name + ".png") });
    return page;
  }
  const start = world();
  start.players[0].customized = true;
  const first = await open("clearing", start);
  assert.equal(await first.title(), "Amberstory");
  assert.equal(await first.locator("#places .hunt:visible").count(), 0);
  assert.equal(await first.locator("aside .checklist b").count(), 3);
  assert.equal(await first.locator("#places .quest-target:visible").count(), 3);
  await first.locator('footer [data-op="inventory"]').click();
  await first.locator('[data-op="bags"]').click();
  await first.locator(".worn .mirror").waitFor();
  assert.equal(await first.locator("[data-equip-slot]").count(), 6);
  assert.equal(await first.locator(".tool-belt [data-item]").count(), 0);
  await first.screenshot({path:out("equipment.png")});
  assert.equal(
    await first.locator('[data-tool-slot="spear"] b').textContent(),
    "Weapon",
  );
  await first.locator('[data-op="crafting"]').click();
  await first.locator(".tool-recipe").first().waitFor();
  assert.equal(await first.locator(".tool-recipe").count(), toolSlots.length);
  assert.equal(await first.locator(".craft-catalog .tool-action button:enabled").count(), toolSlots.length);
  for(const tool of toolSlots){
    await first.locator(tool==="axe"?'[data-op="openAxe"]':`[data-op="openTool:${tool}"]`).click();
    const assembly=first.locator(`[data-op="craftTool:${tool}"]`);
    assert.ok(await assembly.isDisabled());
    assert.equal(await first.locator(".axe-slot").count(),3);
    assert.equal(await first.locator(".resin-input").count(),tool==="spear"?1:0);
    assert.equal(await assembly.evaluate(b=>getComputedStyle(b).filter),"grayscale(1)");
    assert.equal(await first.locator(".part-chain img").first().evaluate(b=>getComputedStyle(b).filter),"none");
    await first.screenshot({path:out("tool-"+tool+".png")});
    await first.locator('[data-op="axeBack"]').click();
  }
  assert.equal(await first.locator(".pack-pane [data-cell]").count(), 24);
  await first.screenshot({ path: out("craft.png") });
  await first.locator('[data-op="close"]').click();
  await first.locator('footer [data-op="build"]').click();
  const plans = first.locator('dialog [data-op^="place:"]');
  await plans.first().waitFor();
  assert.deepEqual(
    await plans.evaluateAll((els) => els.map((e) => e.dataset.op).sort()),
    ["place:crate", "place:rack"],
  );
  const ingredients = first.locator("dialog .ingredient");
  assert.deepEqual(await ingredients.allTextContents(), ["0/6", "0/2", "0/6"]);
  assert.equal(await ingredients.locator("[data-material]").count(), 3);
  await first.screenshot({ path: out("plans.png") });
  assert.equal(await first.locator("#inventory-key").isVisible(), false);
  await first.close();

  const ready = world();
  Object.assign(ready.players[0], {
    customized: true,
    wood: 1,
    axeHead: 1,
    plantCord: 1,
  });
  const tutorial = await open("craft-key", ready);
  const key = tutorial.locator("#inventory-key");
  await key.waitFor();
  assert.match(await key.innerText(), /^Press\s*I$/);
  const cap = key.locator("kbd");
  assert.equal(await cap.evaluate((el) => el.getAnimations().length), 0);
  await tutorial.emulateMedia({ reducedMotion: "no-preference" });
  const travel = await cap.evaluate((el) => {
    const [press] = el.getAnimations();
    press.pause();
    const depth = (fraction) => {
      press.currentTime = press.effect.getTiming().duration * fraction;
      return (
        el.getBoundingClientRect().top -
        el.parentElement.getBoundingClientRect().top
      );
    };
    return [depth(0), depth(0.18), depth(0.5)];
  });
  assert.ok(travel[1] > travel[0]);
  assert.equal(travel[2], travel[0]);
  assert.equal(
    await tutorial.locator("#places .quest-target:visible").count(),
    0,
  );
  await tutorial.keyboard.press("i");
  await tutorial.locator('[data-op="openAxe"]').waitFor();
  await key.waitFor({ state: "hidden" });
  await tutorial.keyboard.press("i");
  await key.click();
  await tutorial.locator('[data-op="openAxe"]').click();
  await tutorial.locator('.axe-slot[data-ready=true]').first().waitFor();
  assert.equal(await tutorial.locator(".axe-slot[data-ready=true]").count(),3);
  await tutorial.screenshot({path:out("axe-workspace.png")});
  const axe = tutorial.locator('[data-op="craftTool:axe"]');
  assert.equal(
    await axe.evaluate(
      (button) => getComputedStyle(button.closest(".tool-recipe")).filter,
    ),
    "none",
  );
  const releaseAssembly = await beginPart(tutorial, "craftTool:axe");

  await tutorial.locator(".axe-motion[data-process=assemble]").waitFor();
  assert.equal(await key.isVisible(), false);
  await tutorial.screenshot({ path: out("crafting.png") });
  await tutorial.locator(".axe-result").waitFor({ timeout: 60000 });
  await releaseAssembly();

  await tutorial.locator('[data-op="bags"]').click();
  await tutorial
    .locator('.cell[data-item="axe"]')
    .dragTo(tutorial.locator('[data-tool-slot="axe"]'));
  await tutorial.locator('[data-tool-slot="axe"][data-item="axe"]').waitFor();
  await tutorial.keyboard.press("i");
  await tutorial.locator("aside").getByText("Chop your first tree").waitFor();
  assert.equal(await key.isVisible(), false);
  await tutorial.close();

  const town = world();
  town.players = toolSlots.map((tool, i) => {
    const p = player(i);
    withTools(p);
    Object.assign(p, {
      customized: true,
      x: i * 140 - 210,
      y: 55,
      zone: "Amberfall",
      anim: 5000,
      action: tool,
      quest: 2,
    });
    p.motion.dir.x = i < 2 ? 1 : -1;
    return p;
  });
  const hero = town.players[0];
  hero.buildings.push(
    { ...site("rack", -125, -90), batch: { worker: false, ready: 200 } },
    { ...site("rack", 120, -90), batch: { worker: false, ready: 0 } },
  );
  const scene = await open("work", town);
  const badges = scene.locator("#places .production:visible");
  assert.equal(await badges.count(), 2);
  assert.equal(await badges.locator('[data-material="leather"]').count(), 2);
  for (const value of await badges.allTextContents())
    assert.doesNotMatch(value, /[a-z]/i);
  const painted = await scene.evaluate(() => window.painted);
  for (const id of toolSlots) {
    const file = "avatar-" + id + ".webp";
    assert.ok(
      painted.some(([src, w, h]) => src === file && w === 96 && h === 96),
      file + " missing from tool thumbnail",
    );
    assert.ok(
      painted.some(([src, w, h]) => src === file && w === 560 && h === 316),
      file + " missing from swing",
    );
  }
  const post = await open("garrison", preset("military").world);
  const weapons = await post.evaluate(() =>
    window.painted.filter(([, width]) => width === 560).map(([name]) => name),
  );
  for (const weapon of ["ironSpear", "reinforcedBow"])
    assert.ok(
      weapons.includes("kit-" + weapon + ".webp"),
      weapon + " must be visible in hand",
    );
  await post.close();
  assert.deepEqual(errors, []);
  console.log(
    "Rendered opening, crafting, plans, held tools, production and pickup. Inspect the PNGs for style and alignment.",
  );
} finally {
  await browser?.close();
  rmSync(tmp, { recursive: true, force: true });
}
