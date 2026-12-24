// A complete harvest requires a real press. Wait for the completed stack,
// never a loose chip that may appear before the final hit.
export async function holdHarvest(page, marker, material) {
  if (Array.isArray(marker)) await page.mouse.move(...marker);
  else await marker.hover();
  await page.mouse.down();
  try {
    await page.waitForFunction(
      (material) => {
        window.dispatchEvent(new Event("pagehide"));
        const w = JSON.parse(localStorage["maple.world.7"]);
        return w.drops.some(
          (d) =>
            d.zone === w.players[0].zone && d.kind === material && !d.loose,
        );
      },
      material,
      { timeout: 45000, polling: 150 },
    );
  } finally {
    await page.mouse.up();
  }
}
