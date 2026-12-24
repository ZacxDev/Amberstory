import { chromePath } from "./scripts/browser.mjs";
import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";
import { createServer } from "vite";
const server = await createServer({ server: { host: "127.0.0.1", port: 0 } });
await server.listen();
const browser = await chromium.launch({ executablePath: chromePath() });
try {
  const page = await browser.newPage();
  await page.goto(server.resolvedUrls.local[0] + "art/tree.webp");
  for (const zone of await page.evaluate(
    async () => (await import("/geography.ts")).regions,
  )) {
    const data = await page.evaluate(
      async (zone) =>
        (await (await import("/ground.ts")).ground(zone))
          .toDataURL("image/webp", 0.9)
          .split(",")[1],
      zone,
    );
    await writeFile(
      "public/art/vale-" + zone + ".webp",
      Buffer.from(data, "base64"),
    );
  }
} finally {
  await browser.close();
  await server.close();
}
