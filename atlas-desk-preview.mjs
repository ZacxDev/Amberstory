// Chat, dictation and feedback in the served Atlas, against a stand-in study
// service and a throwaway feedback file. Needs a built Atlas:
// npm run atlas && node --import tsx atlas-desk-preview.mjs [atlas-output/index.html]
import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { desk } from "./atlas-desk.ts";
import { atlasServer } from "./atlas-serve.ts";
import { chromePath } from "./scripts/browser.mjs";

const root = mkdtempSync(join(tmpdir(), "atlas-desk-preview-")), dir = join(root, "atlas-private"), file = join(dir, "feedback.json");
for (const d of ["atlas-private", "atlas-output"]) mkdirSync(join(root, d));
copyFileSync(process.argv[2] ?? "atlas-output/index.html", join(root, "atlas-output", "index.html"));
writeFileSync(join(root, "atlas-output", "mechanics.json"), '{"sourceHash":"a","generatorHash":""}');

// The study service: one thread per claim, answers written in pieces.
const threads = {}, listeners = new Set(), asked = [];
let hold = false, turns = 0;
const tell = (slug, ev) => listeners.forEach((l) => l.slug === slug && l.res.write("data: " + JSON.stringify(ev) + "\n\n"));
const answer = "It holds, with **one** doubt.\n\n- See [the study](https://example.org/a_b_c?x=1&y=2)\n- <img src=x onerror=alert(1)> [bad](javascript:alert(1))\n\n## Suggested resolution\nReplace the iron plate with sinew.";
const study = createServer(async (req, res) => {
  const url = new URL(req.url, "http://x"), name = url.pathname.split("/").pop(), slug = url.searchParams.get("slug");
  const parts = [];
  for await (const p of req) parts.push(p);
  const body = Buffer.concat(parts).toString("latin1");
  const json = (data, status = 200) => res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(data));
  if (req.headers.authorization !== "Bearer preview-token") return json({ error: "no" }, 401);
  if (name === "health") return json({ chat: true, dictation: true });
  if (name === "threads") return json({ slug, turns: threads[slug]?.turns ?? [], pending: threads[slug]?.pending });
  if (name === "stt") return json(body.length > 200 ? { text: "spoken words" } : { error: "empty" }, body.length > 200 ? 200 : 400);
  if (name === "stream") {
    const l = { slug, res };
    listeners.add(l);
    res.on("close", () => listeners.delete(l));
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    return res.write('data: {"type":"hello"}\n\n');
  }
  const q = JSON.parse(body), t = (threads[q.slug] ??= { turns: [] });
  const finish = (outcome, text) => {
    if (!t.pending) return;
    t.turns.push({ id: t.pending.id, question: t.pending.question, answer: text, sources: ["https://example.org/source"], error: outcome === "interrupted" ? "Stopped." : "" });
    const { id } = t.pending;
    delete t.pending;
    tell(q.slug, { type: "done", turn: id, outcome });
  };
  if (name === "stop") return finish("interrupted", "Half"), json({ stopped: true });
  asked.push(q);
  const id = "t" + ++turns;
  t.pending = { id, question: q.question };
  json({ turn: id }, 202);
  tell(q.slug, { type: "status", turn: id });
  tell(q.slug, { type: "tool", turn: id, id: "1", phase: "running", label: "Reading a lesson" });
  if (!hold) setTimeout(() => {
    tell(q.slug, { type: "delta", turn: id, text: answer.slice(0, 40) });
    tell(q.slug, { type: "delta", turn: id, text: answer.slice(40) });
    finish("succeeded", answer);
  }, 150);
});
const listen = (server) => new Promise((ok) => server.listen(0, "127.0.0.1", () => ok("http://127.0.0.1:" + server.address().port)));
writeFileSync(join(dir, "token"), "preview-token\n");
writeFileSync(join(dir, "chat.json"), JSON.stringify({ url: (await listen(study)) + "/owner", tokenFile: join(dir, "token") }));
const atlas = atlasServer({ root, desk: desk(root), discuss: "https://study.example/{id}" });
let up = true;
const game = createServer((req, res) => (up ? void atlas.handle(req, res, true).then((hit) => hit || res.writeHead(404).end()) : res.destroy()));
const base = await listen(game);
const saved = () => JSON.parse(readFileSync(file, "utf8"));
const until = async (what, test) => {
  for (let i = 0; i < 120; i++) {
    try { if (test()) return; } catch {}
    await new Promise((ok) => setTimeout(ok, 50));
  }
  assert.fail("never happened: " + what);
};

const browser = await chromium.launch({ executablePath: chromePath(), args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
try {
  for (const width of [1340, 390]) {
    rmSync(file, { force: true });
    for (const k of Object.keys(threads)) delete threads[k];
    hold = false;
    const errors = [], context = await browser.newContext({ viewport: { width, height: 860 }, permissions: ["microphone"] });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    page.on("pageerror", (e) => errors.push(e.message));
    const fits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), "too wide");
    const shot = (name) => page.screenshot({ path: `/tmp/atlas-desk-${name}-${width}.png` });
    // Marks made in the browser before the game saved them move over.
    await page.goto(base + "/atlas#/sources");
    const digest = await page.evaluate(() => snapshot.claims.find((c) => c.id === "flax").digest);
    await page.evaluate((digest) => localStorage.setItem("amberstory.atlas.review.1", JSON.stringify({ marks: [{ id: "flax", digest, verdict: "approved", note: "" }] })), digest);
    await page.reload();
    await until("old marks move to the file", () => saved().marks[0].id === "flax");
    assert.equal(await page.evaluate(() => localStorage.getItem("amberstory.atlas.review.1")), null);

    // Ask about a claim without leaving the page.
    await page.goto(base + "/atlas#/sources/claim/bow-plate");
    const pane = page.locator("#desk");
    await page.locator('main [data-desk="discuss"]').click();
    await pane.getByRole("button", { name: "Does this claim hold up?" }).click();
    await pane.getByText("Suggested resolution").waitFor();
    assert.equal(asked.at(-1).slug, "claim--bow-plate");
    assert.match(asked.at(-1).highlight, /Suggestion in the Atlas: Replace the plate/);
    await pane.getByRole("button", { name: "Add to my feedback" }).waitFor();
    assert.equal(await pane.locator('.answer a[href="https://example.org/a_b_c?x=1&y=2"]').count(), 1);
    assert.equal(await pane.locator('img, a[href^="javascript"]').count(), 0);
    assert.equal(await pane.locator('a[href="https://study.example/bow-plate"]').count(), 1);
    await fits();
    await shot("chat");
    // Its suggestion becomes the note on the claim, saved at once.
    await pane.getByRole("button", { name: "Add to my feedback" }).click();
    await until("the suggestion is saved", () => saved().marks.find((m) => m.id === "bow-plate")?.note === "Replace the iron plate with sinew.");
    // A follow-up does not repeat the suggestion. Stop ends a long answer.
    hold = true;
    await pane.locator("#desk-question").fill("And then?");
    await page.keyboard.press("Enter");
    await pane.getByText("Reading a lesson").waitFor();
    assert.equal(asked.at(-1).highlight, "");
    // The answer survives a reload while it is being written.
    await page.reload();
    await page.locator('main [data-desk="discuss"]').click();
    await pane.getByText("And then?").waitFor();
    await pane.getByRole("button", { name: "Stop", exact: true }).click();
    await pane.getByText("Stopped.").waitFor();
    hold = false;
    // Speak instead of typing.
    const speak = async (box) => {
      const button = page.locator(`[data-desk="dictate"][data-into='${box}']`);
      await button.click();
      await page.getByText("Listening…").waitFor();
      await page.waitForTimeout(400);
      await button.click();
      await page.waitForFunction((b) => document.querySelector(b)?.value.endsWith("spoken words"), box);
    };
    await pane.locator("#desk-question").fill("Say");
    await speak("#desk-question");
    assert.equal(await pane.locator("#desk-question").inputValue(), "Say spoken words");
    // The page's arrow keys must not move while typing.
    await page.keyboard.press("ArrowLeft");
    assert.match(page.url(), /claim\/bow-plate$/);
    await page.keyboard.press("Escape");
    assert.ok(await pane.isHidden());
    await speak('[data-claim-note="bow-plate"]');
    await until("dictated note is saved", () => saved().marks.find((m) => m.id === "bow-plate").note === "Replace the iron plate with sinew. spoken words");

    // Feedback about any page.
    await page.evaluate(() => (location.hash = "#/quests/stop-14"));
    await page.locator("#desk-open").click();
    await pane.getByText("14 Furnace").first().waitFor();
    await pane.locator("#desk-note").fill("The furnace <b>feels</b> slow");
    await pane.getByRole("button", { name: "Save feedback" }).click();
    await pane.getByText("The furnace <b>feels</b> slow").waitFor();
    assert.deepEqual(saved().notes.map((n) => [n.page, n.title, n.text]), [["quests/stop-14", "14 Furnace", "The furnace <b>feels</b> slow"]]);
    await fits();
    await shot("feedback");
    // The game server stops for a moment. Nothing is lost.
    up = false;
    await pane.locator("#desk-note").fill("Second note");
    await pane.getByRole("button", { name: "Save feedback" }).click();
    await page.waitForTimeout(500);
    assert.equal(saved().notes.length, 1);
    up = true;
    await until("the note lands when the server is back", () => saved().notes.length === 2);
    await pane.getByText("Second note").waitFor();
    await pane.getByRole("button", { name: "Delete" }).first().click();
    await until("a note is deleted", () => saved().notes.length === 1 && saved().notes[0].text !== "Second note");
    await pane.getByRole("button", { name: "Close" }).click();
    // Everything is there after a reload.
    await page.goto(base + "/atlas#/sources/claim/bow-plate");
    await page.reload();
    await page.waitForFunction(() => document.querySelector('[data-claim-note="bow-plate"]')?.value.includes("spoken words"));
    assert.equal(await page.locator("#desk-open small").innerText(), "3");
    await fits();
    await shot("claim");
    assert.deepEqual(errors, []);
    await context.close();
    console.log("Chat, dictation and saved feedback passed at " + width);
  }
} finally {
  await browser.close();
  for (const s of [study, game]) { s.closeAllConnections(); s.close(); }
  rmSync(root, { recursive: true });
}
