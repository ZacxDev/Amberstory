import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { digest, hashSources, root } from "./history.mjs";
import { campaignCheckpoints } from "./checkpoints.ts";

export function sourceHash() {
  return digest(
    hashSources("", /\.ts$/) + hashSources("atlas-tools", /\.(ts|mjs)$/),
  );
}
export function generateCheckpoints(outdir = join(root, "dist", "campaign")) {
  const hash = sourceHash();
  const { seed, checkpoints, files, finish } = campaignCheckpoints();
  if (sourceHash() !== hash)
    throw Error("Campaign sources changed while recording. Please regenerate.");
  const manifest = { version: 1, sourceHash: hash, seed, checkpoints };
  mkdirSync(outdir, { recursive: true });
  for (const [file, raw] of files) writeFileSync(join(outdir, file), raw);
  writeFileSync(
    join(outdir, "index.json"),
    JSON.stringify(manifest, null, 2) + "\n",
  );
  console.log(
    `Traditional seed ${seed}, ${checkpoints.length} checkpoints from ${files.size} verified saves. Continued through tick ${finish.tick}, ${finish.defenses} defenses. Next objective: ${finish.objective}.`,
  );
  return manifest;
}
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1])
)
  generateCheckpoints(process.argv[2]);
