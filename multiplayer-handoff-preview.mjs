// Two isolated virtual origins, both fulfilled by the local Vite server.
// No real publishing, public requests, storage or browser profile involved.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
const source = "http://127.0.0.1:5174",
  publicOrigin = "https://maple-transfer.test";
const vite = "http://127.0.0.1:" + (process.env.PORT || 5288);
const browser = await chromium.launch({ executablePath: chromePath() });
try {
  for (const canPublish of [true, false]) {
    const context = await browser.newContext();
    const errors = [];
    context.on("page", (page) =>
      page.on("pageerror", (e) => errors.push(e.message)),
    );
    const g = {
      room: "aa11111111222222",
      token: "test-session",
      recovery: "test-recovery",
      id: 0,
    };
    let created = 0;
    await context.route("**/*", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (![source, publicOrigin].includes(url.origin)) return route.abort();
      if (url.pathname === "/@vite/client")
        return route.fulfill({
          contentType: "application/javascript",
          body: "export const createHotContext=()=>({accept(){},prune(){}}),updateStyle=()=>{},removeStyle=()=>{},injectQuery=x=>x;",
        });
      if (url.pathname === "/api/config")
        return route.fulfill({
          json: {
            publicOrigin,
            canPublish: url.origin === source && canPublish,
            requiresHostKey: url.origin !== source,
          },
        });
      if (url.pathname === "/api/worlds/info")
        return route.fulfill({
          json: { room: g.room, members: [{ id: 0, name: "Aster" }] },
        });
      if (url.pathname.startsWith("/api/worlds/")) {
        const body = req.postDataJSON();
        assert.equal(
          url.pathname,
          canPublish ? "/api/worlds/publish" : "/api/worlds/create",
        );
        assert.equal(url.origin, canPublish ? source : publicOrigin);
        assert.equal(body.name, "Aster");
        assert.equal(body.state.players[0].xp, 475);
        if (!canPublish) assert.equal(body.hostKey, "test-only");
        created++;
        return route.fulfill({ json: g });
      }
      if (url.pathname === "/") {
        const html = url.searchParams.has("room")
          ? "<h2>Arrived</h2>"
          : `<script type="module">
        import {multiplayer} from "/multiplayer-ui.ts";
        const client=multiplayer(new URLSearchParams(location.search),()=>({players:[{xp:475,customized:true}]}),()=>{},()=>{});
        if(location.search)client.start();else client.show();
       </script>`;
        return route.fulfill({ contentType: "text/html", body: html });
      }
      const response = await context.request.get(
        vite + url.pathname + url.search,
      );
      await route.fulfill({ response });
    });
    const page = await context.newPage();
    page.on("dialog", (d) => d.accept());
    await page.goto(source);
    await page.locator("#multi-name").fill("Aster");
    if (canPublish) {
      await page.evaluate(() => {
        window.realOpen = window.open;
        window.open = () => null;
      });
      await page.locator("[data-op=create]").click();
      await page.locator("[data-op=open-host]").waitFor();
      assert.equal(created, 1);
      await page.evaluate(() => {
        window.open = window.realOpen;
      });
    }
    const [child] = await Promise.all([
      page.waitForEvent("popup"),
      page
        .locator(canPublish ? "[data-op=open-host]" : "[data-op=create]")
        .click(),
    ]);
    if (!canPublish) {
      await child.locator("#multi-host-key").fill("test-only");
      await child.locator("[data-op=confirm-host]").click();
    }
    await child.getByText("Arrived").waitFor();
    assert.equal(child.url(), publicOrigin + "/?room=" + g.room);
    assert.equal(created, 1);
    assert.equal(
      await child.evaluate(
        (room) => JSON.parse(localStorage["maple.membership.1." + room]).token,
        g.room,
      ),
      g.token,
    );
    assert.equal(
      await page.evaluate(() => Object.keys(localStorage).length),
      0,
    );
    assert.deepEqual(errors, []);
    console.log(
      "Popup handoff passed",
      canPublish ? "local publish with popup retry" : "manual confirmation",
    );
    await context.close();
  }
} finally {
  await browser.close();
}
