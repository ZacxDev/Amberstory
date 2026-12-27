import { test } from "node:test";
import assert from "node:assert/strict";
import { equipmentReport, reportBatch } from "./equipment-report.ts";
import { latestEquipment } from "./equipment-reader.ts";
import { formatEvent } from "./event-log.ts";
import { command } from "./world.ts";
import { preset } from "./playtest.ts";
import { craftedGear } from "./gear.ts";
import { slots } from "./equipment.ts";

test("MCP reports the active outfit, distinguishes uniforms and excludes the save and bag", () => {
  const w = preset("town").world,
    p = w.players[0],
    actor = p.residents[0];
  p.equipped.body = "mail";
  p.wornGear.body = craftedGear(p, "mail", "bronze");
  const json = JSON.stringify(equipmentReport(p));
  assert.ok(!json.includes(p.wornGear.body.uid));
  assert.doesNotMatch(json, /"bag"|"residents"|"uid"|"gold"/);
  const rows = reportBatch(json, "test", 123, Date.now()).map(formatEvent);
  const result = latestEquipment(rows.join(""));
  assert.ok(result && "equipment" in result);
  assert.equal(result.status, "recent");
  assert.equal(result.member, "Founder");
  assert.equal(
    result.equipment.find((x) => x.slot === "body")?.material,
    "bronze",
  );
  assert.equal(
    latestEquipment(rows.join(""), Date.now() + 60000)?.status,
    "stale",
  );
  command(w, p, { op: "switchCharacter", i: actor.id });
  const switched = equipmentReport(p);
  assert.equal(switched.memberId, actor.id);
  assert.ok(switched.equipment.some((x) => x.uniform));
  assert.ok(!JSON.stringify(switched).includes('"bronze"'));
});

test("MCP skips incomplete or mixed reports, and strips extra log fields", () => {
  const data = equipmentReport(preset("town").world.players[0]);
  const parts = reportBatch(
    JSON.stringify({ ...data, secret: "never" }),
    "first",
    7,
    42,
  );
  assert.ok(parts.length > 1);
  const lines = parts.map(formatEvent);
  assert.equal(latestEquipment(lines.slice(1).join("")), undefined);
  assert.equal(
    latestEquipment(
      formatEvent({ ...parts[0], session: "other" }) + lines.slice(1).join(""),
    ),
    undefined,
  );
  const last = latestEquipment(lines.join("") + lines[0] + "{");
  assert.equal(last?.tick, 7);
  assert.ok(!JSON.stringify(last).includes("never"));
  assert.deepEqual(reportBatch("a".repeat(2401), "first", 7, 42), []);
});

test("a fully equipped loadout fits a single recorder batch", () => {
  const p = preset("town").world.players[0];
  const data = equipmentReport(p);
  const json = JSON.stringify({
    ...data,
    equipment: slots.map((slot) => ({
      slot,
      id: "workGloves",
      name: "Deepwood Hunter Gloves",
      uniform: false,
      set: "Deepwood Hunter",
      sprite: "hunter-gloves",
      upgrade: 3,
      sockets: ["ruby", "ruby"],
      condition: 0.1234567890123456,
    })),
  });
  const batch = reportBatch(json, "test", 3, 45);
  assert.ok(batch.length > 0 && batch.length <= 24, String(json.length));
  assert.equal(
    latestEquipment(batch.map(formatEvent).join(""))?.equipment.length,
    slots.length,
  );
});
