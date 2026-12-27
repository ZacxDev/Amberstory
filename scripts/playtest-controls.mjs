// Browser journeys use the same controls as the player.
export async function resumePlaytest(page) {
  await page.locator("#playtest-bar button").click();
  const menu = page.locator("#playtest-menu");
  const resume = menu.getByRole("button", { name: "Resume", exact: true });
  if (await resume.isVisible()) await resume.click();
  await menu.getByLabel("Close playtest menu").click();
}

export async function markTownRoute(page) {
  await page.locator('footer [data-op="map"]').click();
  await page.locator('[data-op="region:town"]').click();
  await page.locator('[data-op="waypoint:town"]').click();
}
