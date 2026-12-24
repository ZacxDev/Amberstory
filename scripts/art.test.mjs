import { test } from "node:test";
import assert from "node:assert/strict";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { approved, root, checkArt, outputs, sheets } from "./art.mjs";

test("art checks reject missing, unreviewed, swapped and stale assets without rewriting them", (t) => {
  const base = mkdtempSync(join(tmpdir(), "maple-negative-"));
  t.after(() => rmSync(base, { force: true, recursive: true }));
  for (const [folder, files] of [
    ["art-source", { ...approved.references, ...approved.atlases }],
    ["public/art", { ...approved.originals, ...approved.sprites }],
  ]) {
    mkdirSync(join(base, folder), { recursive: true });
    for (const file of Object.keys(files))
      copyFileSync(join(root, folder, file), join(base, folder, file));
  }
  checkArt(base);
  const path = (file) => join(base, file);
  const change = (name, fn, reason) => {
    fn(path(name));
    assert.throws(() => checkArt(base), reason);
    copyFileSync(join(root, name), path(name));
  };
  change(
    "art-source/style-reference.png",
    (file) => writeFileSync(file, "placeholder"),
    /style-reference/,
  );
  change(
    "art-source/props.png",
    (file) => writeFileSync(file, "stale"),
    /props.png/,
  );
  change(
    "public/art/rabbit0.webp",
    (file) => copyFileSync(path("public/art/rabbit1.webp"), file),
    /rabbit0/,
  );
  change(
    "public/art/rock.webp",
    (file) => rmSync(file),
    /Missing regular file/,
  );
  checkArt(base);
  writeFileSync(path("public/art/new.svg"), "<svg/>");
  assert.throws(() => checkArt(base), /Unregistered public asset/);
});
test("a sheet cannot replace originals, collide with another output or omit a frame", () => {
  const layout = structuredClone(sheets);
  const row = layout["fauna.png"][0].names;
  row[0] = "rabbit";
  assert.throws(() => checkArt(root, approved, layout), /overwrite original/);
  row[0] = row[1];
  assert.throws(() => outputs(layout), /Duplicate sprite/);
  row[0] = "rabbit0";
  row.pop();
  assert.throws(() => outputs(layout), /Uneven grid/);
});

test("flat silhouettes fail the same screen the original painted subjects pass", async (t) => {
  const { checkShading, magick, runtime } = await import("./art.mjs");
  const tmp = mkdtempSync(join(tmpdir(), "maple-shading-"));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  for (const name of ["rabbit", "wolf", "rock", "stump"])
    checkShading(join(runtime, name + ".webp"));
  const flat = join(tmp, "flat.webp");
  magick(
    join(runtime, "rabbit.webp"),
    "-channel",
    "RGB",
    "-fill",
    "#dbb694",
    "-colorize",
    "100",
    "+channel",
    flat,
  );
  assert.throws(() => checkShading(flat), /too little interior shading/);
});
