// Node 24. Run from a private data directory with a single writer (systemd timer).
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
  mkdtempSync,
} from "node:fs";
import { resolve } from "node:path";

const source = process.env.AMBER_SOURCE;
if (!source?.endsWith("/"))
  throw Error("Set AMBER_SOURCE to the public dist directory ending with /");
const network = spawnSync(
  "nmcli",
  ["-t", "-f", "GENERAL.METERED", "dev", "show"],
  { encoding: "utf8", env: { ...process.env, LC_ALL: "C" } },
);
if (/METERED:yes/.test(network.stdout || "")) {
  console.log("Deferring installation on a metered connection.");
  process.exit(0);
}
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const read = (name) => JSON.parse(readFileSync(name, "utf8"));
const active = existsSync("active.json") ? read("active.json") : {};
const stage = resolve("staging");
mkdirSync(stage, { recursive: true, mode: 0o700 });
const copy = (paths) => {
  const result = spawnSync(
    "rsync",
    [
      "--timeout=90",
      "--checksum",
      "--files-from=-",
      "--no-links",
      "--no-devices",
      "--no-specials",
      "-e",
      "ssh -F /dev/null -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=8",
      ...(active.current ? ["--copy-dest=" + resolve(active.current)] : []),
      "--",
      source,
      stage + "/",
    ],
    { input: paths.join("\n") + "\n", stdio: ["pipe", "inherit", "inherit"] },
  );
  if (result.status !== 0) throw result.error ?? Error("Incomplete transfer");
};
copy(["release.json"]);
const { files, version } = read("staging/release.json");
if (
  !Array.isArray(files) ||
  sha(JSON.stringify(files)) !== version ||
  !files.some((f) => f.url === "/index.html") ||
  !files.some((f) => f.url === "/sw.js") ||
  !files.every(
    (f) =>
      /^\/(?:[\w-]+\.)?[\w-]+$/.test(f.url) ||
      /^\/(art|assets|campaign)\/[\w.-]+\.[\w]+$/.test(f.url),
  )
)
  throw Error("Invalid release manifest");
function valid(dir) {
  try {
    return (
      read(dir + "/release.json").version === version &&
      files.every(({ url, sha256, bytes }) => {
        const info = lstatSync(dir + url);
        return (
          info.isFile() &&
          info.size === bytes &&
          sha(readFileSync(dir + url)) === sha256
        );
      })
    );
  } catch {
    return false;
  }
}
if (active.version === version && valid(active.current)) process.exit(0);
copy(files.map((f) => f.url.slice(1)));
if (!valid(stage))
  throw Error("Verification failed, keeping the current version");
const next = mkdtempSync("release-");
renameSync(stage, next);
writeFileSync(
  "active.tmp",
  JSON.stringify({ current: next, previous: active.current, version }),
);
renameSync("active.tmp", "active.json");
if (
  /^release-[a-zA-Z0-9]{6}$/.test(active.previous) &&
  active.previous !== active.current
)
  rmSync(active.previous, { recursive: true, force: true });
console.log("Installed", version.slice(0, 12), files.length, "files");
