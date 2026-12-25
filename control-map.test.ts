import assert from "node:assert/strict";
import test from "node:test";
import {
  defaults,
  bindingFor,
  conflict,
  assign,
  readBindings,
  stick,
  keyName,
} from "./control-map.ts";
test("Keyboard alternatives and gamepad bindings swap only in their own input namespace", () => {
  const m = defaults();
  assert.equal(m.map.primary, "M");
  assert.equal(m.skills.primary, "K");
  assert.equal(conflict(m, "pad", "A")?.action, "use");
  assert.equal(conflict(m, "secondary", "A")?.action, "left");
  assign(m, "map", "secondary", "ArrowLeft");
  assert.equal(m.left.secondary, "");
  assert.equal(m.map.secondary, "ArrowLeft");
  assign(m, "inventory", "pad", "A");
  assert.equal(m.use.pad, "Y");
  assert.equal(m.left.primary, "A");
  assert.equal(keyName(" "), "Space");
  assert.equal(keyName("k"), "K");
});
test("Stored controls roundtrip while malformed or duplicate entries restore safe defaults", () => {
  const map = defaults();
  assign(map, "map", "primary", "K");
  const prefs = { map, deadzone: 0.35 };
  assert.deepEqual(readBindings(JSON.stringify(prefs)), prefs);
  map.up.primary = "K";
  for (const raw of [
    JSON.stringify(prefs),
    "bad",
    "null",
    '{"map":{},"deadzone":0.99}',
  ])
    assert.deepEqual(readBindings(raw), readBindings(null));
});
test("Radial dead zone suppresses drift and scales diagonal motion", () => {
  assert.deepEqual(stick(0.1, 0.1), { dx: 0, dy: 0 });
  const axis = stick(0.6, 0);
  assert.ok(Math.abs(axis.dx - 0.5) < 1e-6);
  const d = stick(-1, 1);
  assert.ok(Math.abs(Math.hypot(d.dx, d.dy) - 1) < 1e-6);
  assert.equal(d.dx, -d.dy);
});

test("Mouse buttons share keyboard alternatives and persist independently of controller mappings", () => {
  const map = defaults();
  assign(map, "pickup", "secondary", "Mouse3");
  assign(map, "use", "secondary", "Mouse2");
  const prefs = { map, deadzone: 0.25 };
  assert.deepEqual(readBindings(JSON.stringify(prefs)), prefs);
  assert.equal(conflict(map, "primary", "Mouse2")?.action, "use");
  assert.equal(conflict(map, "pad", "Mouse2"), undefined);
});

test("roster shortcuts preserve custom keys from before character switching", () => {
  const map: Partial<ReturnType<typeof defaults>> = defaults();
  delete map.roster;
  delete map.nextMember;
  delete map.previousMember;
  map.inventory!.primary = "U";
  map.jump!.pad = "L3";
  const restored = readBindings(JSON.stringify({ map, deadzone: 0.2 }));
  assert.equal(restored.map.inventory.primary, "U");
  assert.equal(restored.map.roster.primary, "");
  assert.equal(restored.map.roster.pad, "");
  assert.equal(restored.map.nextMember.primary, "]");
  assert.equal(restored.map.previousMember.primary, "[");
});

test("standard layout uses contextual R and Classic remains a valid saved keyboard", () => {
  const defaultsMap = defaults();
  assert.equal(bindingFor(defaultsMap, "primary", "R"), "toggleWeapon");
  assert.equal(bindingFor(defaultsMap, "primary", "R", true), "flip");
  assert.equal(bindingFor(defaultsMap, "primary", "E"), "use");
  assert.equal(bindingFor(defaultsMap, "primary", "Space"), "jump");
  assert.equal(bindingFor(defaultsMap, "primary", "Shift"), "roll");
  for (const map of [defaultsMap, defaults(true)]) {
    const prefs = { map, deadzone: 0.37 };
    assert.deepEqual(readBindings(JSON.stringify(prefs)), prefs);
  }
  const classic = defaults(true);
  assert.equal(bindingFor(classic, "primary", "Space"), "use");
  assert.equal(bindingFor(classic, "primary", "E"), "toggleWeapon");
  assert.equal(bindingFor(classic, "primary", "J"), "jump");
});
test("moving a shared key swaps both contexts, rebinding one preserves the other", () => {
  const map = defaults();
  assign(map, "journal", "primary", "R");
  assert.equal(bindingFor(map, "primary", "Q"), "toggleWeapon");
  assert.equal(bindingFor(map, "primary", "Q", true), "flip");
  assign(map, "toggleWeapon", "primary", "Z");
  assert.equal(bindingFor(map, "primary", "Q", true), "flip");
  assert.equal(bindingFor(map, "primary", "Z"), "toggleWeapon");
  const prefs = { map, deadzone: 0.25 };
  assert.deepEqual(readBindings(JSON.stringify(prefs)), prefs);
});
