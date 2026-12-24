import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  renameSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import {
  root,
  digest,
  canonical,
  compare,
  observations,
  validate,
} from "./history.mjs";
import { generate } from "./generate.mjs";
import { render } from "./viewer.mjs";
const [task = "build", ...args] = process.argv.slice(2);
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const history = join(root, "atlas-history");
const labelFile = join(history, "latest");
const output = join(root, "atlas-output");
const privateDir = join(root, "atlas-private");
function write(dir, name, body) {
  mkdirSync(dir, { recursive: true });
  const path = join(dir, name),
    temp = path + "." + process.pid + ".tmp";
  writeFileSync(temp, body, { flag: "wx" });
  renameSync(temp, path);
}
const validLabel = (label) =>
  typeof label === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(label);
function milestone(label) {
  if (!validLabel(label))
    throw Error("Use a milestone name with letters, digits, _ or -");
  return join(history, label + ".json");
}
function load(ref) {
  const path = validLabel(ref) ? milestone(ref) : resolve(ref);
  return validate(read(path));
}
function baseline() {
  return existsSync(labelFile)
    ? load(readFileSync(labelFile, "utf8").trim())
    : null;
}
function fingerprint(snapshot) {
  const data = canonical(snapshot);
  return [digest(data), digest(render(snapshot))].join(" ");
}
function report(snapshot, earlier, dir = output) {
  const delta = earlier ? compare(earlier, snapshot) : null;
  write(dir, "index.html", render(snapshot, delta));
  if (delta) write(dir, "changes.json", canonical(delta));
  if (dir === output) {
    write(dir, "mechanics.json", canonical(snapshot));
    write(
      dir,
      "simulations.json",
      canonical({ curves: snapshot.curves, simulations: snapshot.simulations }),
    );
  }
  console.log("Report", join(dir, "index.html"));
  console.log("Snapshot", snapshot.sourceHash.slice(0, 12), snapshot.metrics);
  if (delta)
    console.log("Change counts", {
      added: delta.added.length,
      removed: delta.removed.length,
      changed: delta.changed.length,
    });
}
if (task === "diff") {
  if (args.length < 1 || args.length > 2)
    throw Error("Usage: npm run atlas:diff -- BASE [TARGET]");
  report(args[1] ? load(args[1]) : await generate(), load(args[0]));
} else if (task === "simulate") {
  const { simulate } = await import("./simulation.ts");
  write(output, "simulations.json", canonical(await simulate()));
  console.log("Saved atlas-output/simulations.json");
} else if (task === "fingerprint") {
  console.log(fingerprint(await generate()));
} else if (task === "private") {
  if (args.length !== 1)
    throw Error("Pass one file of local observation counts");
  const snapshot = await generate();
  report(
    { ...snapshot, observations: observations(read(args[0]), snapshot) },
    baseline(),
    privateDir,
  );
} else if (["build", "check", "snapshot"].includes(task)) {
  if (
    task === "snapshot"
      ? !validLabel(args[0]) || args.length !== 1
      : args.length
  )
    throw Error("Use npm run atlas:snapshot -- NAME to save a named milestone");
  const snapshot = await generate();
  const base = baseline();
  if (task === "check") {
    const other = spawnSync(
      process.execPath,
      ["--import", "tsx", "atlas-tools/cli.mjs", "fingerprint"],
      {
        cwd: root,
        encoding: "utf8",
        env: { ...process.env, TZ: "Pacific/Auckland" },
      },
    );
    assert.equal(other.status, 0, other.stderr);
    assert.equal(
      other.stdout.trim(),
      fingerprint(snapshot),
      "Independent process produced different JSON or HTML",
    );
    assert.equal(
      snapshot.findings.filter((f) => f.level === "error").length,
      0,
      "Atlas has blocking findings",
    );
    console.log("Reproducible JSON and HTML", fingerprint(snapshot));
  }
  if (task === "snapshot") {
    const file = milestone(args[0]);
    mkdirSync(history, { recursive: true });
    writeFileSync(file, canonical(snapshot), { flag: "wx" });
    write(history, "latest", args[0] + "\n");
    console.log("Milestone", args[0]);
  }
  report(snapshot, base);
} else throw Error("Unknown atlas command");
