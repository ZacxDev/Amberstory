import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { applyChange, chatService, desk, readFeedback, reviewFormat } from "./atlas-desk.ts";
import { atlasServer } from "./atlas-serve.ts";
import { claimDigest } from "./claims-doc.ts";
import { readReview, reviewFormat as reviewed } from "./claims-review.ts";
import { claims } from "./claims.ts";

const mine = { "X-Atlas": "1" };
const listen = async (t: TestContext, server: ReturnType<typeof createServer>) => {
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return "http://127.0.0.1:" + (server.address() as AddressInfo).port;
};
async function setup(t: TestContext, { chat = "" } = {}) {
  const root = mkdtempSync(join(tmpdir(), "atlas-desk-")), dir = join(root, "atlas-private");
  mkdirSync(dir);
  mkdirSync(join(root, "atlas-output"));
  writeFileSync(join(root, "atlas-output", "index.html"), '<html><meta http-equiv="Content-Security-Policy" content="x"></html>');
  writeFileSync(join(root, "atlas-output", "mechanics.json"), JSON.stringify({ sourceHash: "a", generatorHash: "" }));
  writeFileSync(join(dir, "token"), "SECRET-TOKEN\n");
  if (chat) writeFileSync(join(dir, "chat.json"), JSON.stringify({ url: chat, tokenFile: join(dir, "token") }));
  t.after(() => rmSync(root, { recursive: true }));
  const world = { own: true }, atlas = atlasServer({ root, desk: desk(root) });
  const base = await listen(t, createServer((req, res) => void atlas.handle(req, res, world.own).then((hit) => hit || res.writeHead(404).end())));
  return {
    world, base, file: join(dir, "feedback.json"),
    get: (path: string, init?: RequestInit) => fetch(base + path, { headers: mine, ...init }),
    post: (path: string, data: unknown) => fetch(base + path, { method: "POST", headers: mine, body: JSON.stringify(data) }),
  };
}
const mark = (id: string, note = "") =>
  ({ id, digest: claimDigest(claims[id]), verdict: note ? "revise" as const : "approved" as const, note });

test("marks and notes are saved, changed and removed, and the file is a review as it stands", async (t) => {
  const { file, get, post } = await setup(t);
  assert.deepEqual(await (await get("/atlas/feedback")).json(), { format: reviewFormat, version: 1, marks: [], notes: [] });
  assert.ok(!existsSync(file), "looking must not create a file");
  await post("/atlas/feedback", { mark: mark("yew-bow") });
  await post("/atlas/feedback", { mark: mark("flax", "Say how it is spun") });
  await post("/atlas/feedback", { mark: mark("yew-bow", "Use elm") });
  await post("/atlas/feedback", { mark: mark("brass") });
  await post("/atlas/feedback", { clear: "brass" });
  await post("/atlas/feedback", { note: { page: "quests/stop-14", title: "14 Furnace", text: "  Too slow  " } });
  await post("/atlas/feedback", { note: { page: "map/plan:furnace", title: "Furnace", text: "Second" } });
  await post("/atlas/feedback", { remove: 2 });
  const saved = readFeedback(file);
  assert.deepEqual(saved.marks.map((m) => [m.id, m.verdict, m.note]), [["flax", "revise", "Say how it is spun"], ["yew-bow", "revise", "Use elm"]]);
  assert.deepEqual(saved.notes.map((n) => [n.id, n.page, n.text]), [[1, "quests/stop-14", "Too slow"]]);
  assert.equal(reviewFormat, reviewed);
  assert.deepEqual(readReview(readFileSync(file, "utf8")).map((m) => m.id), ["flax", "yew-bow"]);
});

test("changes made at the same time are all kept", async (t) => {
  const { file, post } = await setup(t);
  const ids = Object.keys(claims).slice(0, 30);
  await Promise.all(ids.map((id) => post("/atlas/feedback", { mark: mark(id) })));
  assert.deepEqual(readFeedback(file).marks.map((m) => m.id).sort(), [...ids].sort());
});

test("a damaged file is reported and left alone", async (t) => {
  const { file, get, post } = await setup(t);
  for (const text of ["{ broken", '{"format":"something else"}']) {
    writeFileSync(file, text);
    assert.equal((await get("/atlas/feedback")).status, 500);
    assert.equal((await post("/atlas/feedback", { mark: mark("flax") })).status, 500);
    assert.equal(readFileSync(file, "utf8"), text);
  }
});

test("malformed changes are refused", async (t) => {
  const { file, post } = await setup(t);
  for (const change of [null, 3, {}, { mark: {} }, { mark: { ...mark("flax"), verdict: "maybe" } },
    { mark: { ...mark("flax"), note: "x".repeat(1001) } }, { note: { page: "p", title: "t", text: "  " } }])
    assert.equal((await post("/atlas/feedback", change)).status, 400, JSON.stringify(change));
  assert.equal((await post("/atlas/feedback", { note: { page: "p", title: "t", text: "x".repeat(40_000) } })).status, 413);
  assert.ok(!existsSync(file));
  assert.throws(() => applyChange({ format: reviewFormat, version: 1, marks: [], notes: [] }, { nothing: 1 } as never));
});

// A stand-in study service that records what reaches it.
async function study(t: TestContext) {
  const seen: { path: string; auth?: string; type?: string; body: string }[] = [], state = { closed: 0 };
  const url = await listen(t, createServer(async (req: IncomingMessage, res) => {
    const parts: Buffer[] = [];
    for await (const p of req) parts.push(p);
    seen.push({ path: req.url!, auth: req.headers.authorization, type: req.headers["content-type"], body: Buffer.concat(parts).toString() });
    if (req.url!.startsWith("/owner/stream")) {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.write('data: {"type":"hello"}\n\n');
      req.socket.on("close", () => state.closed++);
      return;
    }
    if (req.url === "/owner/stop") return void res.writeHead(302, { Location: "http://elsewhere.example/" }).end();
    if (req.url === "/owner/health") return void res.writeHead(200, { "Content-Type": "text/html" }).end("<b>login</b>");
    res.writeHead(req.url === "/owner/chat" ? 409 : 200, { "Content-Type": "application/json" });
    res.end('{"error":"busy"}');
  }));
  return { url: url + "/owner", seen, state };
}

test("the chat passes through with the token, which never comes back", async (t) => {
  const far = await study(t);
  const { get, post, base } = await setup(t, { chat: far.url });
  const res = await post("/atlas/chat/chat", { slug: "claim--flax", question: "Q" });
  assert.deepEqual([res.status, await res.json()], [409, { error: "busy" }]);
  assert.deepEqual([far.seen[0].path, far.seen[0].auth, far.seen[0].body], ["/owner/chat", "Bearer SECRET-TOKEN", '{"slug":"claim--flax","question":"Q"}']);
  await get("/atlas/chat/threads?slug=claim--flax");
  assert.equal(far.seen[1].path, "/owner/threads?slug=claim--flax");
  const form = new FormData();
  form.append("audio", new Blob(["sound"]), "a.webm");
  await fetch(base + "/atlas/chat/stt", { method: "POST", headers: mine, body: form });
  assert.match(far.seen[2].type!, /^multipart\/form-data; boundary=/);
  assert.match(far.seen[2].body, /sound/);
  // A login page or a redirect is not an answer.
  for (const [path, init] of [["health", {}], ["stop", { method: "POST", body: "{}" }]] as const)
    assert.equal((await get("/atlas/chat/" + path, init)).status, 502, path);
  for (const path of ["other", "constructor", "chat%2F..%2Fx"]) assert.equal((await get("/atlas/chat/" + path)).status, 404, path);
  assert.equal((await get("/atlas/chat/chat")).status, 405);
  const page = await (await get("/atlas")).text();
  assert.match(page, /atlasDesk=\{chat:true\}/);
  assert.ok(!page.includes("SECRET") && !page.includes(far.url));
});

test("a live answer arrives as it is written, and leaving the page ends it", async (t) => {
  const far = await study(t);
  const { get } = await setup(t, { chat: far.url });
  const gone = new AbortController();
  const res = await get("/atlas/chat/stream?slug=claim--flax", { signal: gone.signal });
  const { value } = await res.body!.getReader().read();
  assert.match(new TextDecoder().decode(value), /hello/);
  gone.abort();
  for (let i = 0; i < 50 && !far.state.closed; i++) await new Promise((ok) => setTimeout(ok, 20));
  assert.equal(far.state.closed, 1);
});

test("visitors and other sites cannot read or write", async (t) => {
  const far = await study(t);
  const { world, base, file, get, post } = await setup(t, { chat: far.url });
  await post("/atlas/feedback", { mark: mark("flax") });
  const before = readFileSync(file, "utf8");
  const tries = async () => {
    for (const [path, init] of [["feedback", {}], ["feedback", { method: "POST", body: '{"clear":"flax"}' }], ["chat/health", {}], ["chat/chat", { method: "POST", body: "{}" }]] as const) {
      const res = await fetch(base + "/atlas/" + path, { ...init, headers: world.own ? {} : mine });
      assert.equal(res.status, 403, path);
      assert.ok(!(await res.text()).includes("flax"));
    }
  };
  await tries(); // On this computer, but without the header another site cannot send.
  world.own = false;
  await tries();
  assert.ok(!(await (await get("/atlas")).text()).includes("atlasDesk"));
  assert.equal(readFileSync(file, "utf8"), before);
  assert.equal(far.seen.length, 0);
});

test("without a study service there is feedback but no chat", async (t) => {
  const { get } = await setup(t);
  assert.match(await (await get("/atlas")).text(), /atlasDesk=\{chat:false\}/);
  assert.equal((await get("/atlas/chat/health")).status, 404);
  const { get: dead } = await setup(t, { chat: "http://127.0.0.1:9/owner" });
  assert.equal((await dead("/atlas/chat/health")).status, 502);
  const dir = mkdtempSync(join(tmpdir(), "atlas-chat-"));
  t.after(() => rmSync(dir, { recursive: true }));
  for (const bad of ["{", "{}", '{"url":"file:///x","tokenFile":"y"}', '{"url":"http://x?a","tokenFile":"y"}']) {
    writeFileSync(join(dir, "chat.json"), bad);
    assert.equal(chatService(join(dir, "chat.json")), undefined, bad);
  }
});
