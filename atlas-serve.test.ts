import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { atlasServer, discussUrl, localAtlas, publishedAtlas } from "./atlas-serve.ts";
// @ts-expect-error The Atlas tools are plain JavaScript.
import { render } from "./atlas-tools/viewer.mjs";

const address = "https://study.example/#amberstory/{id}/ask";
async function setup(t: TestContext, { tools = true, discuss = "", tangent = "", claims = [] as object[] } = {}) {
  const root = mkdtempSync(join(tmpdir(), "atlas-serve-"));
  const output = join(root, "atlas-output");
  mkdirSync(output);
  const world = { source: "a".repeat(64), builds: 0, fail: false, own: true, finish: () => {} };
  let stamp = 1;
  const publish = (hash: string) => {
    writeFileSync(join(output, "index.html"),
      '<html><head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'"></head>Atlas ' + hash[0] + "</html>");
    writeFileSync(join(output, "mechanics.json"), JSON.stringify({ sourceHash: hash, generatorHash: "", stamp: stamp++, claims }));
  };
  const atlas = atlasServer({
    root, discuss, tangent,
    ...(tools ? {
      source: async () => world.source,
      build: (done: (error?: string) => void) => {
        world.builds++;
        const hash = world.source;
        world.finish = () => {
          if (!world.fail) publish(hash);
          done(world.fail ? "broken" : undefined);
        };
        return () => {};
      },
    } : {}),
  });
  const server = createServer((req, res) => void atlas.handle(req, res, world.own).then((hit) => hit || res.writeHead(404).end()));
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  t.after(() => { atlas.stop(); server.close(); rmSync(root, { recursive: true }); });
  const base = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
  const get = (path: string, init?: RequestInit) => fetch(base + path, { redirect: "manual", ...init });
  return { atlas, world, publish, get, output, status: async () => (await get("/atlas/status")).json() };
}

test("a first visit builds the Atlas, then serves it", async (t) => {
  const { world, get, status } = await setup(t);
  assert.match(await (await get("/atlas")).text(), /Building the Atlas/);
  await get("/atlas");
  assert.equal(world.builds, 1);
  world.finish();
  assert.match(await (await get("/atlas/")).text(), /Atlas a/);
  assert.deepEqual(await status(), { state: "current", page: "a".repeat(12) });
  assert.equal(world.builds, 1);
});

test("changed source is rebuilt once it settles, and the old copy stays up meanwhile", async (t) => {
  const { atlas, world, publish, get, status } = await setup(t);
  publish(world.source);
  assert.equal(await atlas.check(), "current");
  world.source = "b".repeat(64);
  assert.equal((await status()).state, "stale");
  world.source = "c".repeat(64);
  assert.equal(await atlas.check(), "stale");
  assert.equal(world.builds, 0);
  assert.equal(await atlas.check(), "building");
  assert.match(await (await get("/atlas")).text(), /Atlas a/);
  // An edit during the build leaves the result out of date.
  world.source = "d".repeat(64);
  world.finish();
  assert.match(await (await get("/atlas")).text(), /Atlas c/);
  assert.equal(await atlas.check(), "building");
  world.finish();
  assert.deepEqual(await status(), { state: "current", page: "d".repeat(12) });
  assert.equal(world.builds, 2);
});

test("a failed build keeps the last good copy and waits for a change", async (t) => {
  const { atlas, world, publish, get } = await setup(t);
  publish(world.source);
  Object.assign(world, { source: "b".repeat(64), fail: true });
  await atlas.check();
  await atlas.check();
  world.finish();
  assert.equal(await atlas.check(), "failed");
  assert.equal(await atlas.check(), "failed");
  assert.equal(world.builds, 1);
  assert.match(await (await get("/atlas")).text(), /Atlas a/);
  Object.assign(world, { source: "c".repeat(64), fail: false });
  await atlas.check();
  assert.equal(await atlas.check(), "building");
});

test("only this computer sees the private link or starts a build", async (t) => {
  const { world, publish, get } = await setup(t, { discuss: address });
  world.own = false;
  assert.equal((await get("/atlas")).headers.get("location"), publishedAtlas);
  publish("a".repeat(64));
  world.source = "b".repeat(64);
  const visitor = await (await get("/atlas")).text();
  assert.match(visitor, /Atlas a/);
  assert.ok(!visitor.includes("study.example") && !visitor.includes("<script>"));
  await get("/atlas/status");
  await get("/atlas/status");
  assert.equal(world.builds, 0);
  world.own = true;
  const mine = await get("/atlas");
  assert.ok((await mine.text()).includes(`globalThis.atlasDiscuss="${address}"`));
  assert.match(mine.headers.get("content-security-policy")!, /connect-src 'self'/);
});

test("on this computer each claim links to its page on Tangent; visitors and an unset address get none", async (t) => {
  const claims = [{ id: "bronze-alloy" }, { id: "stone-tipped-spears" }];
  const { world, publish, get } = await setup(t, { tangent: "https://tangent.example/app", claims });
  publish(world.source);
  assert.ok((await (await get("/atlas")).text()).includes('<script>globalThis.atlasTangent={' +
    '"bronze-alloy":"https://tangent.example/app/claims.html?claim=amberstory%2Fbronze-alloy",' +
    '"stone-tipped-spears":"https://tangent.example/app/claims.html?claim=amberstory%2Fstone-tipped-spears"}</script>'));
  world.own = false;
  assert.ok(!(await (await get("/atlas")).text()).includes("tangent.example"));
  for (const tangent of ["", "javascript:alert(1)"]) {
    const unset = await setup(t, { tangent, claims });
    unset.publish(unset.world.source);
    assert.ok(!(await (await unset.get("/atlas")).text()).includes("atlasTangent"), tangent);
  }
});

test("a hosted copy without the tools points to the published Atlas", async (t) => {
  const { get } = await setup(t, { tools: false });
  const res = await get("/atlas");
  assert.deepEqual([res.status, res.headers.get("location")], [302, publishedAtlas]);
  assert.equal((await get("/atlas", { method: "POST" })).status, 405);
  assert.equal((await get("/atlases")).status, 404);
});

test("only an https address with one claim slot is linked", () => {
  assert.equal(discussUrl(address + "\n"), address);
  for (const bad of ["", "http://study.example/{id}", "https://study.example/", "https://x/{id}{id}",
    'https://x/{id}"</script>', "javascript:alert({id})"])
    assert.equal(discussUrl(bad), "", bad);
});

test("the real Atlas page has the policy the server replaces, and the hash covers the game and the tools", async () => {
  assert.match(render.toString(), /<meta http-equiv="Content-Security-Policy" content="[^"]*">/);
  // @ts-expect-error The Atlas tools are plain JavaScript.
  const { atlasSource } = await import("./atlas-tools/history.mjs");
  assert.match(atlasSource(), /^[a-f0-9]{128}$/);
  assert.equal(typeof localAtlas(process.cwd(), () => {}).handle, "function");
});

test("offline Atlas exports the original public document even on loopback", async (t) => {
  const { get, world, publish } = await setup(t, { discuss: address, claims: [{ id: "wheat" }] });
  assert.equal((await get("/atlas/public.html")).status, 503);
  assert.equal(world.builds, 0);
  publish(world.source);
  const offline = await get("/atlas/public.html");
  assert.equal(offline.status, 200);
  assert.match(offline.headers.get("content-security-policy")!, /frame-ancestors 'none'/);
  assert.equal(await offline.text(), '<html><head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'"></head>Atlas a</html>');
  assert.match(await (await get("/atlas")).text(), /atlasDiscuss/);
});

test("the served index defers studies and pictures, while the download stays complete", async t => {
  const {get,world,publish,output} = await setup(t,{discuss:address});
  publish(world.source);
  const snapshot = {health:{note:"<private-looking text>"},automatic:[1],rivalStudy:[2]};
  const html = '<script type="application/json" id="atlas-data">'+JSON.stringify({snapshot,icons:{cat:"data:image/webp;base64,Y2F0"}})+'</script>';
  writeFileSync(join(output,"index.html"),html);
  const response = await get("/atlas/index.json");
  const data = await response.json();
  assert.equal(response.headers.get("content-encoding"),"gzip");
  assert.equal((await get("/atlas/index.json",{headers:{"If-None-Match":response.headers.get("etag")!}})).status,304);
  assert.equal(data.snapshot.health,undefined);
  for (const [key,value] of Object.entries(snapshot)) {
    const part = await get(data.snapshot.sections[key]);
    assert.match(part.headers.get("cache-control")!,/immutable/);
    assert.deepEqual(await part.json(),value);
  }
  assert.equal(await (await get(data.icons.cat)).text(),"cat");
  assert.equal((await get("/atlas/section/"+"0".repeat(64))).status,404);
  assert.equal(await (await get("/atlas/public.html")).text(),html);
});
