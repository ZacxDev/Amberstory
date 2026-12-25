// Use only with a disposable local multiplayer database.
import jsQR from "jsqr";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import assert from "node:assert/strict";
import { world } from "./world.ts";

const origin = "http://127.0.0.1:" + (process.env.PORT || 5288);
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [];
const solo = world(undefined, true);
Object.assign(solo.players[0], { customized: true, gold: 73, xp: 125 });
const tab = async (mobile = false) => {
  const page = await browser.newPage({
    viewport: mobile
      ? { width: 390, height: 760 }
      : { width: 1360, height: 820 },
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  page.setDefaultTimeout(25000);
  await page.addInitScript((state) => {
    localStorage["maple.world.7"] ??= JSON.stringify(state);
    localStorage["maple.playtest.1.named.multi"] ??= "preserved";
    localStorage["maple.playtest.2"] ??= "existing";
    const WS = window.WebSocket;
    window.WebSocket = class extends WS {
      constructor(...args) {
        super(...args);
        if (this.url.includes("/play?room=")) {
          window.roomSocket = this;
          this.addEventListener("message", ({data})=>{
            const frame=JSON.parse(data);
            const tick=frame.state?.t ?? frame.patch?.find(([path])=>path.length===1 && path[0]==="t")?.[1];
            if (typeof tick==="number") window.roomTick=tick;
          });
        }
      }
    };
  }, solo);
  return page;
};
const button = (page, k) =>
  page.locator('[data-op="' + k + '"]:visible').first();
const click = (page, k) => button(page, k).click();
const online = (page) => click(page, "online");
const dialog = (page) => page.locator("#multiplayer");
const done = (page) => click(page, "dismiss");
const share = async (page) => {
  await click(page, "invite");
  const input = page.locator("#multi-link");
  await input.waitFor();
  const url = await input.inputValue();
  assert.match(url, /\/#join=[\w-]{43}$/);
  const card = page.locator(".invite-qr");
  const bytes = await card.screenshot();
  const { pixels, width, height } = await page.evaluate(async (base64) => {
    const image = new Image();
    image.src = "data:image/png;base64," + base64;
    await image.decode();
    const canvas = document.createElement("canvas");
    const width = canvas.width = image.width, height = canvas.height = image.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0);
    return { pixels: Array.from(ctx.getImageData(0,0,width,height).data), width, height };
  }, bytes.toString("base64"));
  assert.ok(jsQR(new Uint8ClampedArray(pixels),width,height)?.data === url, "Rendered QR must decode to this invite");
  return url;
};
const recover = async (page) => {
  await dialog(page).getByText("Private access", { exact: true }).click();
  await click(page, "reveal-code");
  return {
    room: await page.locator("#multi-id").inputValue(),
    code: await page.locator("#multi-private").inputValue(),
  };
};
const expectSolo = async (page) => {
  const saves = await page.evaluate(() => [
    localStorage["maple.world.7"],
    localStorage["maple.playtest.1.named.multi"],
    localStorage["maple.playtest.2"],
  ]);
  assert.equal(saves[1], "preserved");
  assert.equal(saves[2], "existing");
  return saves[0];
};
try {
  const host = await tab();
  await host.goto(origin);
  await online(host);
  await host.locator("#multi-name").fill("Maple Host");
  await host.screenshot({ path: "/tmp/multiplayer-lobby.png" });
  await click(host, "create");
  await host.waitForURL(/\?room=[a-f0-9]{16}/);
  await host.locator("#player-xp b").getByText("Lv 3").waitFor();
  const baseline = await expectSolo(host);
  await host.waitForFunction(()=>Number.isInteger(window.roomTick));
  await host.keyboard.press("Escape");
  await host.getByText("Multiplayer stays live.").waitFor();
  const opening = await host.evaluate(()=>window.roomTick);
  await host.waitForFunction(t=>window.roomTick>t+4,opening);
  assert.equal(await button(host,"saveResume").count(),0);
  await host.keyboard.press("Escape");
  await host.locator('.game-settings').waitFor({state:"hidden"});
  console.log("Shared clock advances with Settings open");
  await online(host);
  const first = await share(host);
  await click(host, "revoke");
  await button(host, "invite").waitFor();
  const url = await share(host);
  const recovery = await recover(host);
  assert.ok(!url.includes(recovery.code) && !url.includes(recovery.room));
  await done(host);
  console.log("Current campaign copied, invite rotated, recovery separated");
  const guest = await tab(true);
  await guest.goto(first);
  await guest
    .getByText(/expired|already used|Invalid invite/i)
    .first()
    .waitFor();
  await guest.goto(url);
  await guest.locator("#multi-name").fill("Ferns");
  await guest.screenshot({ path: "/tmp/multiplayer-join.png" });
  await click(guest, "join");
  await guest.waitForURL(host.url());
  await click(guest, "wear");
  await online(guest);
  await guest.locator("#multi-roster").getByText("Maple Host").waitFor();
  assert.equal(await button(guest, "invite").count(), 0);
  const guestAccess = await recover(guest);
  await done(guest);
  const guestBaseline = await expectSolo(guest);
  await online(host);
  await host.locator("#multi-roster").getByText("Ferns").waitFor();
  await host.locator("#multi-ping").getByText(/ms/).waitFor();
  await host.screenshot({ path: "/tmp/multiplayer-host.png" });
  await host
    .locator("#multiplayer summary")
    .getByText("World settings")
    .click();
  await click(host, "pvp");
  await dialog(host)
    .getByText(/Player raids on/)
    .waitFor();
  await done(host);
  console.log(
    "Explicit guest acceptance, online names, host-only controls and PvP passed",
  );
  await click(host, "diplomacy");
  await click(host, "pact::2");
  await click(guest, "diplomacy");
  await guest.getByText("Accept", { exact: true }).click();
  await click(host, "diplomacy");
  await host
    .getByText(/Truce ·/)
    .first()
    .waitFor();
  await click(host, "close");
  await guest.evaluate(() => window.roomSocket.close());
  await dialog(guest)
    .getByText(/Retrying|Connecting/)
    .first()
    .waitFor();
  await dialog(guest).waitFor({ state: "detached" });
  await guest.reload();
  await guest.locator("header strong").getByText("Briar Glen").waitFor();
  assert.equal(await expectSolo(guest), guestBaseline);
  console.log(
    "Patched snapshots, diplomacy, reconnect and persistent guest passed",
  );
  await host.setViewportSize({ width: 620, height: 540 });
  const recovered = await tab(true);
  await recovered.goto(host.url());
  await recovered.locator("#multi-recovery").fill(guestAccess.code);
  await click(recovered, "recover");
  await recovered.locator("header strong").getByText("Briar Glen").waitFor();
  await guest
    .locator("#multiplayer")
    .getByText(/access required/i)
    .first()
    .waitFor();
  await online(recovered);
  const next = await recover(recovered);
  assert.notEqual(next.code, guestAccess.code);
  await done(recovered);
  await online(host);
  await click(host, "remove:2");
  await dialog(recovered)
    .getByText(/access required/i)
    .first()
    .waitFor();
  await host
    .locator("#multiplayer summary")
    .getByText("World settings")
    .click();
  await click(host, "backups");
  await host.locator("[data-op^='restore:']").first().waitFor();
  await host.locator("[data-op^='restore:']").first().click();
  await host.locator("#player-xp b").getByText("Lv 3").waitFor();
  assert.equal(await expectSolo(host), baseline);
  await online(host);
  await host.locator(".multi-return").click();
  await host.waitForURL(origin + "/");
  await online(host);
  await dialog(host).getByText("Resume", { exact: true }).first().waitFor();
  await host.locator("#multi-name").fill("New host");
  await click(host, "fresh-host");
  await host.waitForURL(/\?room=[a-f0-9]{16}/);
  await click(host, "wear");
  await host.locator("#player-xp b").getByText("Lv 1").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Recovery rotation, removal, backup, solo isolation, saved memberships and fresh hosting passed",
  );
} catch (e) {
  console.error(errors);
  for (const ctx of browser.contexts())
    for (const p of ctx.pages()) {
      console.error((await p.locator("body").innerText()).slice(-450));
    }
  throw e;
} finally {
  await browser.close();
}
