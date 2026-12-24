import { holdHarvest } from "./hold-preview-helper.mjs";
import { chromePath } from "./scripts/browser.mjs";
import { prepareGathering } from "./preview-kit.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: 1360, height: 800 },
});
try {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:" + (process.env.PORT || 5173));
  const button = (op) => page.locator('[data-op="' + op + '"]');
  const marker = (text) =>
    page.locator("#places .quest-target:visible").filter({ hasText: text });
  await button("wear").click();
  await prepareGathering(page);
  await marker("Chop tree").waitFor();
  await marker("Mine stone").waitFor();
  await page.screenshot({ path: "/tmp/quest-start.png" });
  for (const [action, material] of [
    ["Chop tree", "wood"],
    ["Chop tree", "wood"],
    ["Mine stone", "stone"],
  ]) {
    await holdHarvest(page, marker(action), material);
    // The second tree can complete the clearing objective with the
    // first bundle already covering the cost. That bundle has no quest tag.
    if (
      material === "wood" &&
      (await page.locator('header [title="wood"]').count())
    )
      await page.keyboard.press("f");
    else await marker("Pick up " + material).click();
  }
  await page.locator("footer .quest-next").waitFor();
  assert.equal(await page.locator(".quest-target:visible").count(), 0);
  await page.screenshot({ path: "/tmp/quest-build.png" });
  await button("build").click();
  await page.locator('.quest-plan [data-op="place:rack"]').waitFor();
  await page.screenshot({ path: "/tmp/quest-place.png" });
  await button("place:rack").click();
  await page.mouse.click(105, 435);
  await page.waitForTimeout(300);
  await page.locator("body.placing").waitFor();
  await page.keyboard.press("r");
  await page.mouse.move(680, 303);
  await page.screenshot({ path: "/tmp/quest-green.png" });
  await page.mouse.click(680, 303);
  const delivery = page.locator(".worksite.deliver:visible");
  await delivery.hover();
  const details = page.locator("#worksite-tip:visible");
  await details.waitFor();
  assert.equal(await delivery.innerText(), "");
  assert.deepEqual(
    await details
      .locator("[data-material]")
      .evaluateAll((items) => items.map((i) => i.dataset.material)),
    ["wood", "stone"],
  );
  assert.deepEqual(await details.locator(".site-items b").allTextContents(), [
    "0/6",
    "0/2",
  ]);
  await page.screenshot({ path: "/tmp/emp-delivery-icons.png" });
  await delivery.click();
  await page.locator(".worksite.hammer:visible").waitFor();
  await page.keyboard.down("Space");
  await page
    .locator("aside")
    .getByText("Hunt a boar", { exact: true })
    .waitFor();
  await page.keyboard.up("Space");
  await page.reload();
  await page.locator('aside button[data-op="questlog"]').waitFor();
  assert.equal(
    await page.evaluate(
      () =>
        JSON.parse(localStorage["maple.world.7"]).players[0].buildings[0].flip,
    ),
    true,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Clicked tree, stone and bundle helpers, retried a blocked site and placed the recommended rack.",
  );
} catch (e) {
  console.log(await page.locator("body").innerText());
  await page.screenshot({ path: "/tmp/quest-error.png" });
  throw e;
} finally {
  await browser.close();
}
