import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { avatarSources, sheets } from "../avatar-sources.ts";

// One versioned response covers the entire initial wardrobe. Keep the
// coordinates of the reviewed source sheets so the animation rig is shared.
export function avatarPreview() {
  const result = {};
  for (const key of avatarSources) {
    const path = fileURLToPath(
      new URL("../public/art/" + key + ".webp", import.meta.url),
    );
    const sheet = sheets.some((name) => key === "avatar-" + name);
    const [w, h] = execFileSync("magick", [
      "identify",
      "-format",
      "%w %h",
      path,
    ])
      .toString()
      .split(" ")
      .map(Number);
    const image = execFileSync("magick", [
      path,
      "-thumbnail",
      sheet ? "23%" : "64x74>",
      "-strip",
      "-quality",
      "58",
      "-define",
      "webp:alpha-quality=65",
      "webp:-",
    ]);
    result[key] = [w, h, image.toString("base64")];
  }
  return JSON.stringify(result);
}

export function preloadRenderer() {
  let packet;
  return {
    name: "amberstory-preload-renderer",
    apply: "build",
    buildStart() {
      try {
        packet = this.emitFile({
          type: "asset",
          name: "wardrobe.json",
          source: avatarPreview(),
        });
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
        this.warn(
          "ImageMagick unavailable; loading original avatar sheets directly.",
        );
      }
    },
    transformIndexHtml(html, { bundle }) {
      // Pixi selects a renderer dynamically. Make only the WebGL path and
      // its dependencies available while the entry module downloads.
      const tags = Object.values(bundle)
        .filter(
          (file) =>
            file.type === "chunk" &&
            !html.includes('href="/' + file.fileName + '"') &&
            /^(WebGLRenderer|RenderTargetSystem|getTexelRangeBoxes|CanvasPool|browserAll|init|canvasUtils)$/.test(
              file.name,
            ),
        )
        .map(({ fileName }) => ({
          tag: "link",
          injectTo: "head",
          attrs: {
            rel: "modulepreload",
            crossorigin: true,
            href: "/" + fileName,
          },
        }));
      if (packet) {
        const file = Object.values(bundle).find(
          (f) => f.type === "asset" && f.names.includes("wardrobe.json"),
        );
        if (file)
          tags.push({
            tag: "link",
            injectTo: "head",
            attrs: {
              id: "avatar-preview",
              rel: "preload",
              as: "fetch",
              crossorigin: true,
              href: "/" + file.fileName,
            },
          });
      }
      return tags;
    },
  };
}
