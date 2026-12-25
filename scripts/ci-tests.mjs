// Shares the tests out between CI machines.
//   node scripts/ci-tests.mjs game 1/4    every game test, except the long ones
//   node scripts/ci-tests.mjs atlas 1/2   every Atlas test, except the long ones
//   node scripts/ci-tests.mjs long 1/5    one long test
// New tests need no change here. A test is left out of the first two only while
// it is listed below, and a listed test that no longer exists is an error.
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Each plays a settlement for a week, which cannot be divided.
const long = [
  ["atlas-tools/campaign.test.ts", "a continuous fresh solo route earns milestones, visits all regions and exposes unmet goals"],
  ["town-survival.test.ts", "a prepared town left on day 1 lasts seven days"],
  ["town-survival.test.ts", "a prepared town left on day 3.5 lasts seven days"],
  ["town-survival.test.ts", "a prepared town left on day 7 lasts seven days"],
  ["town-survival.test.ts", "the same town without preparation still falls"],
];
// Start these first, each on another machine. The order changes nothing else.
const slow = ["sequences.test.ts", "playtest.test.ts", "test.ts", "progression-quantities.test.ts"];
const root = fileURLToPath(new URL("../", import.meta.url));
const tests = (folder) =>
  readdirSync(root + folder).filter((f) => f.endsWith(".test.ts")).sort().map((f) => folder + f);
const exactly = (name) => "^" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$";

const [part, share = "1/1"] = process.argv.slice(2);
const [index, total] = share.split("/").map(Number);
if (!(index >= 1 && index <= total)) throw Error("Pass a share such as 1/4");
let args;
if (part === "long") {
  if (total !== long.length) throw Error(`There are ${long.length} long tests, not ${total}`);
  const [file, name] = long[index - 1];
  args = ["--test-name-pattern=" + exactly(name), file];
} else if (part === "game" || part === "atlas") {
  // The build runs design.test.ts.
  const files = part === "atlas" ? tests("atlas-tools/")
    : [...new Set([...slow, ...tests("").filter((f) => f !== "design.test.ts")])];
  args = ["--test-concurrency=4", "--test-shard=" + share,
    ...long.map(([, name]) => "--test-skip-pattern=" + exactly(name)), ...files];
} else throw Error("Choose game, atlas or long");

const run = spawnSync(process.execPath, ["--import", "tsx", "--test", "--test-reporter=spec", ...args], {
  cwd: root, encoding: "utf8", maxBuffer: 2 ** 28, stdio: ["ignore", "pipe", "inherit"],
});
process.stdout.write(run.stdout);
// A file in which no name matches still counts as one passing test.
const wanted = part === "long" ? long[index - 1][1] : "";
if (run.status) process.exitCode = 1;
else if (!run.stdout.includes(`✔ ${wanted}`)) {
  console.error("This test did not run: " + (wanted || part));
  process.exitCode = 1;
}
