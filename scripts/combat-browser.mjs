// Use the same sprite hit area as a player instead of depending on a nameplate
// before combat. Install from Playwright before the first navigation.
export function observeTargets(page) {
  return page.addInitScript(() => {
    const previous = window.__PIXI_APP_INIT__;
    window.__PIXI_APP_INIT__ = (app) => {
      previous?.(app);
      window.enemyCenter = (label) => {
        const sprite = app.stage.getChildByLabel(label, true);
        if (!sprite?.visible) return;
        const { x, y } = sprite.toGlobal({
          x: 0,
          y: (0.5 - sprite.anchor.y) * sprite.texture.height,
        });
        return { x, y };
      };
    };
  });
}

export async function strikeSprite(page, label = "m0") {
  await page.waitForFunction((key) => window.enemyCenter?.(key), label);
  const { x, y } = await page.evaluate((key) => window.enemyCenter(key), label);
  await page.mouse.click(x, y);
}
