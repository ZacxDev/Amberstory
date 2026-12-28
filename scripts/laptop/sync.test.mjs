import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

test("mirror installs atomically, repairs damage and keeps a complete previous release", (t) => {
  const source = mkdtempSync(join(tmpdir(), "amber-release-"));
  const mirror = mkdtempSync(join(tmpdir(), "amber-mirror-"));
  t.after(() => {
    for (const dir of [source, mirror])
      rmSync(dir, { recursive: true, force: true });
  });
  const hash = (body) => createHash("sha256").update(body).digest("hex");
  const publish = (html) => {
    const files = Object.entries({
      "index.html": html,
      "sw.js": "// worker",
    }).map(([file, body]) => {
      writeFileSync(join(source, file), body);
      return {
        url: "/" + file,
        bytes: Buffer.byteLength(body),
        sha256: hash(body),
      };
    });
    writeFileSync(
      join(source, "release.json"),
      JSON.stringify({ files, version: hash(JSON.stringify(files)) }),
    );
  };
  const run = () =>
    spawnSync(
      process.execPath,
      [fileURLToPath(new URL("./sync.mjs", import.meta.url))],
      {
        cwd: mirror,
        env: { ...process.env, AMBER_SOURCE: source + "/" },
        encoding: "utf8",
      },
    );
  const pointer = () =>
    JSON.parse(readFileSync(join(mirror, "active.json"), "utf8"));
  const page = (dir) => readFileSync(join(mirror, dir, "index.html"), "utf8");
  publish("v1");
  const result = run();
  if (result.stdout.includes("metered connection"))
    return t.skip("Metered network detected");
  assert.equal(result.status, 0, result.stderr);
  const first = pointer();
  assert.equal(page(first.current), "v1");
  assert.equal(run().status, 0);
  assert.deepEqual(pointer(), first);
  publish("v2");
  writeFileSync(join(source, "index.html"), "XX");
  assert.notEqual(run().status, 0);
  assert.deepEqual(pointer(), first);
  assert.equal(page(first.current), "v1");
  publish("v2");
  assert.equal(run().status, 0);
  const second = pointer();
  assert.equal(page(second.previous), "v1");
  assert.equal(page(second.current), "v2");
  writeFileSync(join(mirror, second.current, "index.html"), "XX");
  assert.equal(run().status, 0);
  assert.equal(page(pointer().current), "v2");
});
