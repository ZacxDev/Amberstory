import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

export const root = fileURLToPath(new URL("../", import.meta.url));
export const canonical = (value) =>
  JSON.stringify(value, (_key, v) => {
    if (typeof v === "number" && !Number.isFinite(v))
      throw Error("Nonfinite measurement");
    if (v && typeof v === "object" && !Array.isArray(v))
      return Object.fromEntries(
        Object.keys(v)
          .sort()
          .map((k) => [k, v[k]]),
      );
    return v;
  }) + "\n";
export const digest = (text) => createHash("sha256").update(text).digest("hex");
export function hashSources(folder, extensions) {
  const files = readdirSync(join(root, folder), { withFileTypes: true })
    .filter((f) => f.isFile() && extensions.test(f.name))
    .map((f) => f.name)
    .sort();
  return digest(
    canonical(
      files.map((file) => [
        file,
        digest(
          readFileSync(join(root, folder, file), "utf8").replaceAll(
            "\r\n",
            "\n",
          ),
        ),
      ]),
    ),
  );
}
export const gameSource = () =>
  hashSources("", /\.(ts|mjs|css|html)$|^package(-lock)?\.json$/);
export const toolSource = () => hashSources("atlas-tools", /\.(ts|js|mjs|css)$/);
// What an Atlas was built from. The game server compares this with a new hash.
export const atlasSource = () => gameSource() + toolSource();
const index = (rows) => new Map(rows.map((row) => [row.id, row]));
const difference = (a, b) => [...a.keys()].filter((k) => !b.has(k)).sort();
const changed = (a, b) =>
  [...a.keys()]
    .filter((k) => b.has(k) && canonical(a.get(k)) !== canonical(b.get(k)))
    .sort();
function changes(a, b) {
  const left = index(a),
    right = index(b);
  return [
    ...difference(left, right),
    ...difference(right, left),
    ...changed(left, right),
  ].sort();
}
const edges = (s) =>
  new Set(
    s.edges.map(({ from, to, kind, evidence }) =>
      canonical([from, to, kind, evidence]),
    ),
  );
// Also embedded verbatim in the offline report for user-selected snapshots.
export function paceChanges(before, after) {
  if (!before.health || !after.health) return [];
  const times = (s) => new Map(s.health.milestones.map((m) => [m.id, m.ticks]));
  const a = times(before),
    b = times(after);
  return [...new Set([...a.keys(), ...b.keys()])]
    .sort()
    .filter((id) => a.get(id) !== b.get(id))
    .map((id) => ({ id, before: a.get(id) ?? null, after: b.get(id) ?? null }));
}
export function compare(before, after) {
  validate(before);
  validate(after);
  const left = index(before.nodes),
    right = index(after.nodes);
  const oldEdges = edges(before),
    newEdges = edges(after);
  const metricKeys = new Set([
    ...Object.keys(before.metrics),
    ...Object.keys(after.metrics),
  ]);
  return {
    from: before.sourceHash,
    to: after.sourceHash,
    added: difference(right, left),
    removed: difference(left, right),
    changed: changed(left, right),
    metrics: Object.fromEntries(
      [...metricKeys]
        .sort()
        .map((k) => [k, (after.metrics[k] ?? 0) - (before.metrics[k] ?? 0)]),
    ),
    addedEdges: difference(newEdges, oldEdges).length,
    removedEdges: difference(oldEdges, newEdges).length,
    pace: paceChanges(before, after),
    changedChecks: changes(
      before.health?.checks ?? [],
      after.health?.checks ?? [],
    ),
    changedPlaystyles: changes(before.playstyles ?? [], after.playstyles ?? []),
    // Snapshots from before the ledger have nothing to compare.
    changedClaims:
      before.claims && after.claims
        ? changes(before.claims, after.claims)
        : [],
    changedCurves: changes(before.curves, after.curves),
    changedSimulations: changes(before.simulations, after.simulations),
  };
}
export function validate(s) {
  assert.equal(s.schemaVersion, 1, "Unknown snapshot format");
  assert.match(s.sourceHash, /^[a-f0-9]{64}$/);
  for (const key of ["nodes", "curves", "simulations"]) {
    assert.ok(Array.isArray(s[key]) && s[key].length > 0, "Empty " + key);
    assert.equal(index(s[key]).size, s[key].length, "Duplicate IDs in " + key);
    for (const row of s[key])
      assert.ok(typeof row.id === "string" && row.id.length);
  }
  if (s.social) {
    const {
      residents,
      relationships,
      standing,
      history,
      days,
      gossip,
      start,
      dayTicks,
      retained,
    } = s.social;
    assert.ok(
      Number.isSafeInteger(retained) &&
        retained >= 0 &&
        retained <= history.length,
      "Invalid retained incident count",
    );
    const people = index(residents);
    assert.ok(
      people.size >= 2 && people.size === residents.length,
      "Invalid social roster",
    );
    const validPair = (a, b) => people.has(a) && people.has(b) && a !== b;
    assert.equal(
      relationships.length,
      people.size * (people.size - 1),
      "Missing personal opinion",
    );
    assert.equal(
      new Set(relationships.map((r) => JSON.stringify([r.observer, r.subject])))
        .size,
      relationships.length,
      "Duplicate personal opinion",
    );
    assert.equal(
      new Set(standing.map((r) => r.subject)).size,
      people.size,
      "Missing reputation",
    );
    assert.equal(standing.length, people.size);
    for (const r of relationships)
      assert.ok(
        validPair(r.observer, r.subject),
        "Unknown relationship endpoint",
      );
    for (const r of [...relationships, ...standing])
      assert.ok(
        people.has(r.subject) &&
          ["trust", "affection", "respect", "fear"].every((k) =>
            Number.isFinite(r[k]),
          ),
        "Invalid opinion",
      );
    assert.equal(
      index(history).size,
      history.length,
      "Duplicate social incident",
    );
    assert.equal(days.length, 30, "Expected one social month");
    let previous = start;
    for (const event of history) {
      assert.ok(
        validPair(event.actor, event.target) &&
          Number.isSafeInteger(event.tick) &&
          event.tick >= previous &&
          event.day >= 1 &&
          event.day <= days.length &&
          Math.ceil((event.tick - start) / dayTicks) === event.day,
        "Invalid social incident",
      );
      previous = event.tick;
    }
    days.forEach((row, i) =>
      assert.ok(
        row.day === i + 1 &&
          row.events === history.filter((a) => a.day === row.day).length,
        "Inconsistent social timeline",
      ),
    );
    assert.ok(
      Number.isFinite(gossip.relay.confidence) &&
        gossip.relay.confidence >= 0 &&
        gossip.relay.confidence <= 100 &&
        gossip.stages.length === 4 &&
        gossip.stages.every(
          (m) =>
            Number.isFinite(m.confidence) &&
            m.confidence >= 0 &&
            m.confidence <= 100,
        ),
      "Invalid report confidence",
    );
  }
  if (s.playstyles) {
    assert.equal(
      index(s.playstyles).size,
      s.playstyles.length,
      "Duplicate playstyle",
    );
    assert.equal(s.playstyles.filter((r) => r.scope === "baseline").length, 1);
    for (const r of s.playstyles) {
      assert.equal(r.seed, s.health.seed);
      assert.ok(["reached", "stalled", "review"].includes(r.status));
      assert.ok(
        r.milestones.every(
          (m) =>
            Number.isSafeInteger(m.ticks) &&
            m.ticks >= 0 &&
            m.ticks <= r.elapsed,
        ),
      );
    }
  }
  if (s.health) {
    for (const rows of [s.health.checks, s.health.milestones]) {
      assert.ok(
        Array.isArray(rows) && index(rows).size === rows.length,
        "Duplicate health IDs",
      );
      for (const row of rows)
        assert.ok(typeof row.id === "string" && row.id.length);
    }
    for (const c of s.health.checks)
      assert.ok(
        ["pass", "fail", "review", "unknown"].includes(c.status) &&
          typeof c.detail === "string",
      );
    for (const m of s.health.milestones)
      assert.ok(Number.isSafeInteger(m.ticks) && m.ticks >= 0);
  }
  const ids = index(s.nodes);
  assert.equal(s.metrics.nodes, ids.size);
  assert.equal(s.metrics.edges, s.edges.length);
  for (const link of s.edges) {
    assert.ok(
      ids.has(link.from) && ids.has(link.to),
      "Dangling link " + link.from + " → " + link.to,
    );
    assert.ok(
      ["declared", "inferred", "verified", "observed", "annotated"].includes(
        link.evidence,
      ),
      "Unknown evidence " + link.evidence,
    );
  }
  for (const f of s.findings)
    assert.ok(ids.has(f.node), "Unknown finding target " + f.node);
  if (s.claims) {
    const claims = index(s.claims);
    assert.equal(claims.size, s.claims.length, "Duplicate claim");
    for (const c of s.claims) {
      assert.match(c.digest, /^[a-f0-9]{16}$/);
      assert.ok(c.records.length + c.planned.length, "Unused claim " + c.id);
      assert.ok(
        c.records.every((id) => ids.has(id)),
        "Unknown record in claim " + c.id,
      );
      assert.equal(c.kind === "historical", c.cites.length > 0, c.id);
      for (const cite of c.cites) assert.match(cite.url, /^https:\/\//);
    }
    for (const [id, list] of Object.entries(s.claimsByRecord))
      assert.ok(ids.has(id) && list.every((k) => claims.has(k)), id);
  }
  for (const item of [...s.nodes, ...s.edges, ...s.curves, ...s.simulations]) {
    assert.ok(
      item.source &&
        !item.source.startsWith("/") &&
        !item.source.includes(".."),
      "Invalid source " + item.source,
    );
  }
  for (const value of Object.values(s.metrics))
    assert.ok(Number.isFinite(value));
  return s;
}
// External observations never enter the canonical graph or milestone files.
export function observations(rows, snapshot) {
  const ids = index(snapshot.nodes);
  assert.ok(Array.isArray(rows));
  const seen = new Set();
  return rows
    .map((row) => {
      const { id, attempts, completions, interruptions } = row;
      assert.ok(
        ids.has(id) && !seen.has(id),
        "Unknown or duplicate observation ID",
      );
      seen.add(id);
      for (const n of [attempts, completions, interruptions])
        assert.ok(Number.isSafeInteger(n) && n >= 0);
      assert.ok(completions <= attempts, "More completions than attempts");
      assert.deepEqual(Object.keys(row).sort(), [
        "attempts",
        "completions",
        "id",
        "interruptions",
      ]);
      return { id, attempts, completions, interruptions };
    })
    .sort((a, b) => (a.id < b.id ? -1 : 1));
}
