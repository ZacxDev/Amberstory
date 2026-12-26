import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { socialStudy } from "./social-study.ts";
import { canonical, validate } from "./history.mjs";
import { render } from "./viewer.mjs";

test("seeded resident month records every local incident and the directed relationships", (t) => {
  const forbid = () => {
    throw Error("Ambient randomness or real time");
  };
  t.mock.method(Date, "now", forbid);
  t.mock.method(Math, "random", forbid);
  const r = socialStudy();
  assert.equal(canonical(r), canonical(socialStudy()));
  assert.equal(r.days.length, 30);
  assert.ok(r.retained > 0 && r.retained < r.history.length);
  assert.equal(r.checks.length, 8);
  assert.ok(r.days.every((row) => row.events > 0 && row.participants >= 2));
  assert.equal(
    r.history.length,
    r.days.reduce((n, d) => n + d.events, 0),
  );
  assert.equal(
    r.relationships.length,
    r.residents.length * (r.residents.length - 1),
  );
  assert.ok(r.relationships.some((row) => row.initial !== row.trust));
  assert.equal(r.standing.length, r.residents.length);
  for (const c of r.checks) assert.equal(c.status, "pass", c.detail);
  const [absent, first, duplicate, confirmed] = r.gossip.stages;
  assert.equal(absent.copies, 0);
  assert.equal(first.copies, 1);
  assert.equal(first.source, "report");
  assert.equal(first.trust, duplicate.trust);
  assert.equal(first.confidence, duplicate.confidence);
  assert.equal(confirmed.source, "corroborated");
  assert.ok(confirmed.confidence > duplicate.confidence);
  assert.ok(r.gossip.relay.confidence < first.confidence);
});
test("legacy snapshots remain usable; missing endpoints, duplicated events and forged confidence fail validation", () => {
  const snapshot = JSON.parse(
    readFileSync(
      new URL("../atlas-history/launch.json", import.meta.url),
      "utf8",
    ),
  );
  assert.equal(validate(snapshot), snapshot);
  const social = socialStudy();
  const data = { ...snapshot, social };
  assert.equal(validate(data), data);
  const first = social.history[0];
  social.history.push(first);
  assert.throws(() => validate(data), /Duplicate social incident/);
  social.history.pop();
  const observer = social.relationships[0].observer;
  social.relationships[0].observer = "missing";
  assert.throws(() => validate(data), /Unknown relationship/);
  social.relationships[0].observer = observer;
  social.gossip.stages[0].confidence = 123;
  assert.throws(() => validate(data), /Invalid report confidence/);
  social.gossip.stages[0].confidence = 0;
  social.residents[0].name = "</script><script>bad()</script>";
  assert.ok(!render(data).includes(social.residents[0].name));
});
