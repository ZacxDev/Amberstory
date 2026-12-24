import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  readFileSync,
  readdirSync,
  lstatSync,
  mkdtempSync,
  rmSync,
  copyFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../", import.meta.url));
export const sources = join(root, "art-source");
export const runtime = join(root, "public/art");
export const readJSON = (file) => JSON.parse(readFileSync(file, "utf8"));
export const sheets = readJSON(join(sources, "sheets.json"));
export const approved = readJSON(join(sources, "reviewed.json"));
export const magick = (...args) =>
  execFileSync("magick", args, { encoding: "utf8" }).trim();
export const digest = (file) =>
  createHash("sha256").update(readFileSync(file)).digest("hex");

export function outputs(layout) {
  const files = new Set();
  for (const [file, rows] of Object.entries(layout)) {
    assert.match(file, /^[\w-]+\.png$/);
    assert(rows.length && rows[0].names.length, "Empty sheet " + file);
    for (const { names, size, frame } of rows) {
      assert.equal(
        names.length,
        rows[0].names.length,
        "Uneven grid in " + file,
      );
      assert.match(size, /^[1-9]\d*x[1-9]\d*$/);
      if (frame) assert.match(frame, /^[1-9]\d*x[1-9]\d*$/);
      for (const name of names) {
        assert.match(name, /^[\w-]+$/);
        assert(!files.has(name + ".webp"), "Duplicate sprite " + name);
        files.add(name + ".webp");
      }
    }
  }
  return files;
}

// This cheap check runs even on machines without ImageMagick or a browser.
export function checkArt(base = root, manifest = approved, layout = sheets) {
  const baked = outputs(layout);
  const errors = [];
  const check = (folder, files) => {
    for (const [name, hash] of Object.entries(files)) {
      const path = join(base, folder, name);
      if (!lstatSync(path, { throwIfNoEntry: false })?.isFile())
        errors.push("Missing regular file " + path);
      else if (digest(path) !== hash)
        errors.push("Changed without art review: " + folder + "/" + name);
    }
  };
  const { references, originals, atlases, sprites } = manifest;
  const artFiles = readdirSync(join(base, "art-source")).filter(
    (n) => /\.(webp|png|svg|gif|jpe?g)$/i.test(n) && n !== "preview.png",
  );
  assert.deepEqual(
    artFiles.sort(),
    [...Object.keys(references), ...Object.keys(atlases)].sort(),
    "Unregistered source or reference image",
  );
  for (const ref of ["style-reference.png", "equipment-reference.png"])
    assert(ref in references, "Missing reference " + ref);
  for (const name of baked)
    assert(!(name in originals), "Cannot overwrite original " + name);
  assert.deepEqual(
    Object.keys(atlases).sort(),
    Object.keys(layout).sort(),
    "Unregistered source sheet",
  );
  assert.deepEqual(
    Object.keys(sprites).sort(),
    [...baked].sort(),
    "Review every exported sprite",
  );
  check("art-source", { ...references, ...atlases });
  check("public/art", { ...originals, ...sprites });
  for (const path of readdirSync(join(base, "public"), { recursive: true })) {
    if (path === "art") continue;
    if (
      !path.startsWith("art/") ||
      !(path.slice(4) in originals || baked.has(path.slice(4)))
    )
      errors.push("Unregistered public asset: " + path);
  }
  if (errors.length)
    throw new Error(
      errors.join("\n") +
        "\nSee DESIGN.md. Run npm run art:review before changing reviewed hashes.",
    );
}

export function bakeInto(dest, layout = sheets) {
  outputs(layout);
  for (const [file, rows] of Object.entries(layout)) {
    const src = join(sources, file);
    const [w, h, opaque] = magick(
      src,
      "-format",
      "%w %h %[opaque]",
      "info:",
    ).split(" ");
    // Painted backgrounds fill one opaque landscape frame at source resolution.
    if (rows[0].backdrop) {
      const [{ names, size }] = rows;
      assert(
        rows.length === 1 &&
          names.length === 1 &&
          (/^room-/.test(names[0]) || names[0] === "maplevale"),
      );
      assert.equal(size, w + "x" + h);
      assert(Number(w) >= 1500 && Number(h) >= 900 && Number(w) > Number(h));
      assert.equal(opaque.toLowerCase(), "true");
      const name = names[0] + ".webp";
      assert(
        !(name in approved.originals),
        "Cannot overwrite original " + name,
      );
      const path = join(dest, name);
      magick(src, "-strip", "-quality", "96", path);
      checkShading(path);
      continue;
    }
    const cell = Number(w) / rows[0].names.length;
    assert(cell === Number(h) / rows.length, file + " must use square cells");
    assert.equal(opaque.toLowerCase(), "false", file + " needs transparency");
    for (const [row, { names, size, frame }] of rows.entries()) {
      const poses = new Set();
      for (const [col, name] of names.entries()) {
        const filename = name + ".webp";
        assert(
          !(filename in approved.originals),
          "Cannot overwrite original " + filename,
        );
        // Painted subjects can straddle the nominal column boundary.
        const cuts = rows[row].cuts;
        // Round shared boundaries once for sheets whose resolution is not a grid multiple.
        const top = rows[row].top ?? Math.round(row * cell),
          heightLimit =
            (rows[row + 1]?.top ?? Math.round((row + 1) * cell)) - top;
        const left = cuts ? cuts[col] : Math.round(col * cell);
        const widthLimit = cuts
          ? cuts[col + 1] - left
          : Math.round((col + 1) * cell) - left;
        const crop = [
          src,
          "-crop",
          widthLimit + "x" + heightLimit + "+" + left + "+" + top,
          "+repage",
        ];
        const bounds = magick(
          ...crop,
          "-alpha",
          "extract",
          "-threshold",
          "12%",
          "-format",
          "%@",
          "info:",
        );
        const [width, height, x, y] = bounds.match(/\d+/g).map(Number);
        assert(
          width > 50 &&
            height > 120 &&
            x > 0 &&
            y > 0 &&
            x + width < widthLimit &&
            y + height < heightLimit,
          name + " empty, too small or clipped: " + bounds,
        );
        const args = [
          ...crop,
          "-crop",
          bounds,
          "+repage",
          "-background",
          "none",
        ];
        if (frame) {
          const [cw, ch] = frame.split("x").map(Number);
          assert(
            width <= cw && height <= ch,
            name + " exceeds its shared frame",
          );
          args.push("-gravity", "South", "-extent", frame);
        }
        const path = join(dest, filename);
        magick(...args, "-resize", size, "-strip", "-quality", "96", path);
        const coverage = Number(
          magick(path, "-alpha", "extract", "-format", "%[fx:mean]", "info:"),
        );
        assert(
          coverage > 0.14 && coverage < 0.95,
          name + " has unexpected transparency",
        );
        checkShading(path);
        if (frame) {
          const hash = digest(path);
          assert(!poses.has(hash), name + " repeats an animation frame");
          poses.add(hash);
        }
      }
    }
  }
}

// Validate the entire batch before publishing any files. Verification never
// repairs drift or refreshes the reviewed baseline.
export function rebuild(publish = false) {
  const tmp = mkdtempSync(join(tmpdir(), "maple-sprites-"));
  try {
    bakeInto(tmp);
    for (const name of outputs(sheets)) {
      const candidate = join(tmp, name);
      if (!publish)
        assert.equal(
          digest(candidate),
          digest(join(runtime, name)),
          name + " differs from its source export (check ImageMagick version)",
        );
      else
        assert(
          !lstatSync(join(runtime, name), {
            throwIfNoEntry: false,
          })?.isSymbolicLink(),
          "Refusing to overwrite linked sprite " + name,
        );
    }
    if (publish)
      for (const name of outputs(sheets))
        copyFileSync(join(tmp, name), join(runtime, name));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// A conservative flat-fill screen, not a style classifier. The original
// rabbit, wolf, rock and stump measure 57–78% at this resolution.
export function checkShading(file) {
  const data = execFileSync("magick", [
    file,
    "-resize",
    "96x96",
    "-gravity",
    "center",
    "-background",
    "none",
    "-extent",
    "96x96",
    "-depth",
    "8",
    "rgba:-",
  ]);
  let pairs = 0,
    shaded = 0;
  for (let i = 4; i < data.length; i += 4) {
    if (i % (96 * 4) === 0 || data[i + 3] <= 240 || data[i - 1] <= 240)
      continue;
    pairs++;
    const diff =
      Math.abs(data[i] - data[i - 4]) +
      Math.abs(data[i + 1] - data[i - 3]) +
      Math.abs(data[i + 2] - data[i - 2]);
    if (diff > 12) shaded++;
  }
  assert(
    pairs > 0 && shaded / pairs >= 0.25,
    file +
      " has too little interior shading (" +
      Math.round((100 * shaded) / (pairs || 1)) +
      "%). Compare it to the painted references.",
  );
}
