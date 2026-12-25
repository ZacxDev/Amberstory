// Shrink the sprites the Atlas shows. Run after a sprite changes or a new one is
// used: node --import tsx atlas-tools/bake-thumbs.mjs (needs ImageMagick).
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { magick, runtime } from "../scripts/art.mjs";

export const artDigest = (name) =>
  createHash("sha256").update(readFileSync(join(runtime, name + ".webp"))).digest("hex").slice(0, 12);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { extract } = await import("./graph.ts");
  const { claimView } = await import("./foundation.ts");
  const { journey } = await import("./journey.ts");
  const { nodes, edges } = await extract();
  const view = claimView(nodes);
  const { stops, pictures } = journey(nodes, edges, view.claims, view.byRecord);
  const names = [...new Set([...Object.values(pictures), ...stops.map((s) => s.picture)])].sort();
  const dir = mkdtempSync(join(tmpdir(), "atlas-thumbs-"));
  try {
    const rows = names.map((name) => {
      const file = join(dir, name + ".webp");
      magick(join(runtime, name + ".webp"), "-trim", "+repage", "-resize", "72x72>", "-strip", "-quality", "62", "-define", "webp:alpha-quality=60", file);
      return `  ${JSON.stringify(name)}: [${JSON.stringify(artDigest(name))}, ${JSON.stringify(readFileSync(file).toString("base64"))}],\n`;
    });
    writeFileSync(new URL("thumbs.js", import.meta.url),
      "// Made by bake-thumbs.mjs from public/art. Artwork © ZacxDev, CC BY 4.0.\n" +
      "// Each entry holds the digest of the full sprite and the small copy.\nexport const thumbs = {\n" + rows.join("") + "};\n");
    console.log("Wrote " + names.length + " thumbnails");
  } finally {
    rmSync(dir, { recursive: true });
  }
}
