export async function beginPart(page, op, touch = false) {
  const button = page.locator('[data-op="' + op + '"]:visible').first();
  await button.scrollIntoViewIfNeeded();
  const box = await button.boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  if (touch) {
    const session = await page.context().newCDPSession(page);
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    return async () => {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await session.detach();
    };
  }
  await page.mouse.move(x, y);
  await page.mouse.down();
  return () => page.mouse.up();
}
export async function holdPart(page, op, work, touch) {
  const release = await beginPart(page, op, touch);
  try {
    return await work();
  } finally {
    await release();
  }
}
