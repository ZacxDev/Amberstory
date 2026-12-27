// Shares the tests out between CI machines.
//   node scripts/ci-tests.mjs game 1/2    every game test, except the long ones
//   node scripts/ci-tests.mjs atlas       every Atlas test, except the long ones
//   node scripts/ci-tests.mjs long 1/2    a share of the long tests
// New tests need no change here. A test is left out of the first two only while
// it is listed below, and a listed test that no longer exists is an error.
import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Each plays a settlement for a week or more, which cannot be divided.
const long = [
  ["atlas-tools/campaign.test.ts", "a continuous fresh solo route earns milestones, visits all regions and exposes unmet goals"],
  ["town-survival.test.ts", "a prepared town left on day 1 lasts seven days"],
  ["town-survival.test.ts", "a prepared town left on day 3.5 lasts seven days"],
  ["town-survival.test.ts", "a prepared town left on day 7 lasts seven days"],
  ["town-survival.test.ts", "the same town without preparation still falls"],
  ["atlas-tools/autoplay.test.ts", "an automatic player finishes the whole game from one fresh save by following the guide"],
  ["atlas-tools/autoplay.test.ts", "the same player finishes on another seed"],
];
// Start these first, spread over the machines. The order changes nothing else.
const slow = ["sequences.test.ts", "playtest.test.ts", "test.ts", "progression-quantities.test.ts"];
const root = fileURLToPath(new URL("../", import.meta.url));
const tests = (folder) =>
  readdirSync(root + folder).filter((f) => f.endsWith(".test.ts")).sort().map((f) => folder + f);
const exactly = (name) => "^" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$";

const [part, share = "1/1"] = process.argv.slice(2);
const [index, total] = share.split("/").map(Number);
if (!(index >= 1 && index <= total)) throw Error("Pass a share such as 1/2");
const node = (args) => ["--import", "tsx", "--test", "--test-reporter=spec", ...args];
// Each run names a test that has to appear among its passes, because a file in
// which no name matches still counts as one passing test.
let runs;
if (part === "long") {
  runs = long.filter((_, i) => i % total === index - 1)
    .map(([file, name]) => ({ wanted: name, args: ["--test-name-pattern=" + exactly(name), file] }));
  if (!runs.length) throw Error(`There are only ${long.length} long tests`);
} else if (part === "game" || part === "atlas") {
  // The build runs design.test.ts.
  const files = part === "atlas" ? tests("atlas-tools/")
    : [...new Set([...slow, ...tests("").filter((f) => f !== "design.test.ts")])];
  runs = [{ wanted: "", args: ["--test-concurrency=4", "--test-shard=" + share,
    ...long.map(([, name]) => "--test-skip-pattern=" + exactly(name)), ...files] }];
} else throw Error("Choose game, atlas or long");

const play = ({ wanted, args }) => new Promise((done) => {
  const run = spawn(process.execPath, node(args), { cwd: root, stdio: ["ignore", "pipe", "inherit"] });
  let out = "";
  run.stdout.setEncoding("utf8").on("data", (s) => (out += s));
  run.on("error", (e) => { console.error(e); process.exitCode = 1; done(); });
  run.on("close", (code) => {
    process.stdout.write(out);
    if (code !== 0) process.exitCode = 1;
    else if (!out.includes(`✔ ${wanted}`)) {
      console.error("This test did not run: " + (wanted || part));
      process.exitCode = 1;
    }
    done();
  });
});
// Two at a time, one for each core of a CI machine.
const next = async () => { for (let run = runs.shift(); run; run = runs.shift()) await play(run); };
await Promise.all([next(), next()]);
