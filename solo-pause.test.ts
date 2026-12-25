import { test } from "node:test";
import assert from "node:assert/strict";
import { soloPause } from "./solo-pause.ts";

test("ordinary solo panels run, nested Settings panels pause until returning and resuming", () => {
  const clock = soloPause(true);
  for (const tab of [
    "inventory",
    "nature",
    "questlog",
    "town",
    "map",
    "build",
  ]) {
    clock.panel("", tab);
    assert.equal(clock.paused, false);
    assert.equal(clock.panel(tab, ""), "");
  }
  for (const child of [
    "controls",
    "nature",
    "creator",
    "questlog",
    "map",
    "town",
  ]) {
    clock.panel("", "settings");
    assert.equal(clock.paused, true);
    clock.panel("settings", child);
    clock.hide();
    assert.equal(clock.away, false);
    assert.equal(clock.panel(child, ""), "settings");
    assert.equal(clock.paused, true);
    assert.equal(clock.panel("settings", ""), "");
    assert.equal(clock.paused, false);
  }
  clock.panel("", "controls");
  assert.equal(clock.paused, true);
});

test("hiding a campaign pauses without navigating and never changes room clocks", () => {
  const campaign = soloPause(true);
  campaign.panel("", "inventory");
  campaign.hide();
  assert.equal(campaign.away, true);
  assert.equal(campaign.paused, true);
  campaign.resume();
  assert.equal(campaign.paused, false);
  const external = soloPause(false);
  external.panel("", "settings");
  external.hide();
  assert.equal(external.paused, false);
  assert.equal(external.panel("controls", ""), "");
});
