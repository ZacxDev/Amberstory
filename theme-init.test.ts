import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";

const code = readFileSync(
  new URL("./theme-init.mjs", import.meta.url),
  "utf8",
);
const key = "amberstory.theme.v1";
function browser(config?: string, legacy?: string) {
  const data = new Map<string, string>();
  if (config) data.set(key, config);
  if (legacy) data.set("amberstory.atlas.theme", legacy);
  let minutes = 0,
    timer: (() => void) | undefined;
  const events = new Map<string, (e: unknown) => void>();
  const listen = (name: string, fn: (e: unknown) => void) =>
    events.set(name, fn);
  const dataset: Record<string, string> = {};
  const media = { matches: true, addEventListener: listen };
  runInNewContext(code, {
    document: {
      documentElement: { dataset },
      getElementById: () => null,
      addEventListener: listen,
    },
    addEventListener: listen,
    matchMedia: () => media,
    Date: class {
      getHours() {
        return Math.floor(minutes / 60);
      }
      getMinutes() {
        return minutes % 60;
      }
      getSeconds() {
        return 14;
      }
      getMilliseconds() {
        return 250;
      }
    },
    localStorage: { getItem: (k: string) => data.get(k) },
    setTimeout: (fn: () => void, ms: number) => {
      assert.equal(ms, 45750);
      timer = fn;
      return 1;
    },
    clearTimeout: () => {
      timer = undefined;
    },
  });
  return {
    dataset,
    media,
    at(h: number, m = 0) {
      minutes = h * 60 + m;
      timer?.();
      return dataset.mode;
    },
    set(config: string) {
      data.set(key, config);
      events.get("storage")!({ key });
    },
    change() {
      events.get("change")!({});
    },
  };
}
test("Local schedule applies before UI mount and switches at both boundaries", () => {
  const b = browser();
  assert.equal(b.dataset.theme, "auto");
  assert.equal(b.dataset.mode, "dark");
  assert.equal(b.at(6, 59), "dark");
  assert.equal(b.at(7), "light");
  assert.equal(b.at(18, 59), "light");
  assert.equal(b.at(19), "dark");
  assert.equal(b.at(0), "dark");
  assert.equal(b.at(11), "light");
});
test("An overnight light period accepts minute precision and clock changes", () => {
  const b = browser(
    JSON.stringify({
      theme: "auto",
      light: "22:03",
      dark: "04:24",
      motion: false,
    }),
  );
  assert.equal(b.dataset.motion, "off");
  assert.equal(b.at(22, 2), "dark");
  assert.equal(b.at(22, 3), "light");
  assert.equal(b.at(4, 23), "light");
  assert.equal(b.at(4, 24), "dark");
  assert.equal(b.at(3, 24), "light");
});
test("Overrides sync across tabs, ignore clock ticks and follow system changes only in System mode", () => {
  const b = browser(undefined, "light");
  assert.equal(b.at(22), "light");
  b.set(JSON.stringify({ theme: "system" }));
  assert.equal(b.dataset.mode, "dark");
  b.media.matches = false;
  b.change();
  assert.equal(b.dataset.mode, "light");
  b.set(JSON.stringify({ theme: "dark" }));
  b.change();
  assert.equal(b.at(13), "dark");
  b.set(JSON.stringify({ theme: "auto" }));
  assert.equal(b.dataset.mode, "light");
});
test("Invalid local preferences recover without changing stored data", () => {
  for (const raw of [
    "bad",
    "null",
    '{"theme":"other","dark":"08:60"}',
    '{"dark":"12:00","light":"12:00"}',
  ]) {
    const b = browser(raw);
    assert.equal(b.at(7), "light");
    assert.equal(b.at(19), "dark");
  }
});
