// Preserve the fixed XP and camera baseline for the post-tutorial journeys.
// starter-preview.mjs covers the actual hand-gathering and crafting sequence.
import { tsImport } from "tsx/esm/api";
const { withTools } = await tsImport("./tool-fixture.ts", import.meta.url);
export async function prepareGathering(page) {
  const w = await page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage["maple.world.7"]);
  });
  withTools(w.players[0]);
  await page.evaluate(
    (w) =>
      window.addEventListener(
        "pagehide",
        () => (localStorage["maple.world.7"] = JSON.stringify(w)),
        { once: true },
      ),
    w,
  );
  await page.reload();
  await page.locator('aside button[data-op="questlog"]').waitFor();
}
