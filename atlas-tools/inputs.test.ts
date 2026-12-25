import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { root } from "./history.mjs";
import { inputHash, inputs } from "./inputs.mjs";

// The scripts whose results CI keeps. A missing input would let it reuse a
// result that a change should have replaced.
const kept = ["atlas-tools/studies.mjs", "town-survival.test.ts", "atlas-tools/campaign.test.ts"];

test("the inputs include every file that Node loads for the long simulations", () => {
  // Importing a test file would play it, so load what the two test instead.
  for (const entry of ["atlas-tools/studies.mjs", "atlas-tools/town-study.ts", "atlas-tools/campaign.ts"]) {
    const listed = [...inputs(entry).keys()];
    const program = `
      import { registerHooks } from "node:module";
      const loaded = [];
      registerHooks({ load(url, context, next) { loaded.push(url); return next(url, context); } });
      await import(${JSON.stringify(new URL("../" + entry, import.meta.url).href)});
      process.stdout.write("\\nLOADED" + JSON.stringify(loaded) + "\\n");`;
    const run = spawnSync(
      process.execPath,
      ["--import", "tsx", "--input-type=module", "--eval", program],
      { cwd: root, encoding: "utf8" },
    );
    const loaded: string[] = JSON.parse(/^LOADED(.*)$/m.exec(run.stdout)?.[1] ?? "[]");
    const own = loaded
      .map((url) => url.split("?")[0])
      .filter((url) => url.startsWith(new URL("../", import.meta.url).href) && !url.includes("/node_modules/"))
      .map((url) => url.slice(new URL("../", import.meta.url).href.length));
    assert.ok(own.includes("world.ts"), entry + " · " + run.stderr);
    assert.deepEqual(own.filter((file) => !listed.includes(file)), [], entry);
  }
});

test("the long simulations read no other files", () => {
  const readers = [...inputs(...kept).keys()].filter((file) =>
    /\breadFile|\breaddir|\bcreateReadStream|\bfetch\(/.test(readFileSync(join(root, file), "utf8")));
  // One looks up its own line numbers, the other the results kept by CI.
  assert.deepEqual(readers, ["atlas-tools/journeys.ts", "atlas-tools/studies.mjs"]);
});

test("game rules change the hash and views do not", () => {
  const listed = inputs(...kept);
  for (const file of ["world.ts", "residents.ts", "clock.ts", "atlas-tools/campaign.ts", "atlas-tools/town-study.ts"])
    assert.ok(listed.has(file), file);
  for (const file of ["main.ts", "atlas-desk.ts", "atlas-tools/viewer-client.js"]) assert.ok(!listed.has(file), file);
  assert.notEqual(inputHash("clock.ts"), inputHash("town.ts"));
});
