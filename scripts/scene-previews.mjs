// Pack tiny first-frame copies of the approved sprites. Keep originals intact
// for detailed rendering, editing, and the artwork verification workflow.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync } from "node:fs";
import { runtime } from "./art.mjs";

function sheet(rows, columns, width, height) {
  const source = execFileSync(
    "magick",
    [
      "montage",
      "-background",
      "none",
      ...rows.map(([key]) => key + ".webp"),
      "-tile",
      columns + "x",
      "-geometry",
      width + "x" + height + "!+0+0",
      "-strip",
      "-quality",
      "44",
      "-define",
      "webp:alpha-quality=60",
      "webp:-",
    ],
    { cwd: runtime, env: { ...process.env, MAGICK_THREAD_LIMIT: "1" } },
  );
  const hash = createHash("sha256").update(source).digest("hex").slice(0, 12);
  const fileName = "assets/scene-" + hash + ".webp";
  const cells = Object.fromEntries(
    rows.map(([key, w, h], i) => [
      key,
      [(i % columns) * width, Math.floor(i / columns) * height, +w, +h],
    ]),
  );
  return {
    fileName,
    source,
    info: { url: "/" + fileName, cells, width, height },
  };
}

export function scenePreviews() {
  let sheets = [];
  let emblem;
  return {
    name: "amberstory-scene-previews",
    apply: "build",
    enforce: "pre",
    config() {
      // ImageMagick is part of the release toolchain, optional for local builds.
      if (spawnSync("magick", ["-version"]).status !== 0) return;
      // A 32px toolbar icon should not download the entire 1.1 MB world map.
      emblem = execFileSync(
        "magick",
        [
          "maplevale.webp",
          "-thumbnail",
          "96x",
          "-strip",
          "-quality",
          "75",
          "webp:-",
        ],
        { cwd: runtime },
      ).toString("base64");
      const files = readdirSync(runtime)
        .filter((name) => name.endsWith(".webp"))
        .sort();
      const rows = execFileSync(
        "magick",
        ["identify", "-ping", "-format", "%t %w %h\n", ...files],
        { cwd: runtime, encoding: "utf8" },
      )
        .trim()
        .split("\n")
        .map((line) => line.split(" "));
      sheets = [
        sheet(
          rows.filter(([, w, h]) => +w < 640 && +h < 640),
          24,
          24,
          24,
        ),
        sheet(
          rows.filter(([key]) => /^(room-|vale-)/.test(key)),
          5,
          180,
          116,
        ),
      ];
      return {
        define: {
          "import.meta.env.AMBER_SCENE_SHEETS": JSON.stringify(
            sheets.map((s) => s.info),
          ),
        },
      };
    },
    transform(code, id) {
      if (emblem && id.endsWith("/woodland.css"))
        return code.replace(
          "url(/art/maplevale.webp)",
          "url(data:image/webp;base64," + emblem + ")",
        );
    },
    buildStart() {
      for (const { fileName, source } of sheets)
        this.emitFile({ type: "asset", fileName, source });
    },
    transformIndexHtml() {
      return sheets.map(({ info }) => ({
        tag: "link",
        attrs: { rel: "preload", as: "image", href: info.url },
      }));
    },
  };
}
