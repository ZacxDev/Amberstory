import { paintedName } from "../material-art.ts";
// Rebuild after changing a building sprite. Each band stores the left and
// right opaque edges as fractions of the source width in thousandths.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { plans } from "../world.ts";
import { roomArt } from "../rooms.ts";
const entries = [];
for (const kind of Object.keys(plans)) {
  const path = "public/art/" + paintedName(roomArt(kind)) + ".webp";
  const [w, h] = execFileSync(
    "magick",
    ["identify", "-format", "%w %h", path],
    { encoding: "utf8" },
  )
    .split(" ")
    .map(Number);
  const alpha = execFileSync("magick", [
    path,
    "-alpha",
    "extract",
    "-depth",
    "8",
    "gray:-",
  ]);
  const edges = [];
  for (let band = 0; band < 16; band++) {
    let start = w,
      end = 0;
    for (
      let y = Math.floor((h * band) / 16);
      y < Math.floor((h * (band + 1)) / 16);
      y++
    )
      for (let x = 0; x < w; x++)
        if (alpha[y * w + x] > 24) {
          start = Math.min(x, start);
          end = Math.max(x + 1, end);
        }
    edges.push(Math.floor((start * 1000) / w), Math.ceil((end * 1000) / w));
  }
  entries.push(
    `  ${kind}: {width:${w},height:${h},edges:[${edges.join(",")}]},`,
  );
}
writeFileSync(
  "building-outlines.ts",
  `// Generated from reviewed sprites by node --import tsx scripts/build-footprints.mjs
export const outlines = {
${entries.join("\n")}
} as const;
`,
);
