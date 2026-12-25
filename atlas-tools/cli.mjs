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
    if (snapshot.playstyles) {
      write(dir, "playstyles.json", canonical(snapshot.playstyles));
      for (const r of snapshot.playstyles)
        console.log(r.id, r.status, r.stop || r.elapsed + " ticks");
    }
    if (snapshot.health) {
      const { checks } = snapshot.health;
      write(
        dir,
        "health.json",
        canonical({ ...snapshot.health, pace: delta?.pace ?? [] }),
      );
      for (const c of checks.filter((c) => c.status === "fail"))
        console.warn("FAIL", c.id, c.detail);
      console.log(
        "Health",
        Object.fromEntries(
          ["pass", "fail", "review", "unknown"].map((k) => [
            k,
            checks.filter((c) => c.status === k).length,
          ]),
        ),
      );
      if (delta?.pace.length) console.warn("Review route timing", delta.pace);
      if (
        delta &&
        (delta.changedCurves.length || delta.changedSimulations.length)
      )
        console.warn(
          "Review balance",
          delta.changedCurves,
          delta.changedSimulations,
        );
    }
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
if (task === "styles") {
  if (args.length > 1) throw Error("Pass at most one playstyle ID");
  const { playstyles } = await import("./playstyles.ts");
  const rows = playstyles(undefined, args[0]);
  write(
    output,
    args.length ? "playstyle-" + rows[0].id + ".json" : "playstyles.json",
    canonical(rows),
  );
  for (const r of rows)
    console.log(
      r.title,
      r.status,
      r.stop || r.elapsed + " ticks",
      r.milestones.length + " quests",
    );
  if (rows.some((r) => r.scope !== "probe" && r.status !== "reached"))
    process.exitCode = 1;
} else if (task === "health") {
  const snapshot = await generate();
  report(snapshot, baseline());
  const goals = snapshot.health.checks.filter(
    (c) => c.id.startsWith("campaign-") && c.status !== "pass",
  );
  for (const c of goals) console.log(c.status, c.title, c.detail);
  if (snapshot.health.checks.some((c) => c.status === "fail"))
    process.exitCode = 1;
  else if (goals.length) process.exitCode = 2;
} else if (task === "diff") {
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
  // With --alone another machine makes the second copy to compare.
  const alone = task === "check" && args.length === 1 && args[0] === "--alone";
  if (
    task === "snapshot"
      ? !validLabel(args[0]) || args.length !== 1
      : args.length && !alone
  )
    throw Error("Use npm run atlas:snapshot -- NAME to save a named milestone");
  const snapshot = await generate();
  const base = baseline();
  if (task === "check") {
    const print = fingerprint(snapshot);
    if (!alone) {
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
        print,
        "Independent process produced different JSON or HTML",
      );
    }
    assert.equal(
      snapshot.findings.filter((f) => f.level === "error").length,
      0,
      "Atlas has blocking findings",
    );
    for (const r of snapshot.playstyles)
      if (r.scope !== "probe")
        assert.equal(
          r.status,
          "reached",
          r.title + " · " + (r.stop || "Missing goals"),
        );
    for (const r of base?.playstyles ?? [])
      if (r.scope !== "probe")
        assert.ok(
          snapshot.playstyles.some((s) => s.id === r.id && s.scope === r.scope),
          "Missing playstyle " + r.id,
        );
    if (base?.health) {
      const current = new Map(
        snapshot.health.checks.map((c) => [c.id, c.status]),
      );
      for (const c of base.health.checks) {
        assert.ok(current.has(c.id), "Missing check " + c.id);
        if (c.status === "pass")
          assert.equal(current.get(c.id), "pass", "Lost passing check " + c.id);
      }
      const known = new Set(
        base.health.checks.filter((c) => c.status === "fail").map((c) => c.id),
      );
      for (const [id, status] of current)
        if (status === "fail") assert.ok(known.has(id), "New failure " + id);
    }
    console.log(alone ? "Fingerprint" : "Reproducible JSON and HTML", print);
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
