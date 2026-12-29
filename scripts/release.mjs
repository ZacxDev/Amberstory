// Run after Vite and the bundled campaign recorder. Only explicit public
// directories enter the laptop and browser release. Never scan the checkout.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const digest = (data) => createHash("sha256").update(data).digest("hex");
export function release(dir) {
  const write = (file, data) => writeFileSync(join(dir, file), data);
  const read = (file) => readFileSync(join(dir, file));
  const manifest = {
    name: "Amberstory",
    short_name: "Amberstory",
    id: "/",
    scope: "/",
    start_url: "/",
    display: "standalone",
    theme_color: "#211c18",
    background_color: "#211c18",
    icons: [
      { src: "/assets/amberstory.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
  const icon = read("art/cat.webp").toString("base64");
  write(
    "assets/amberstory.svg",
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><rect width="512" height="512" rx="88" fill="#382c21"/><image x="25" y="25" width="462" height="462" href="data:image/webp;base64,${icon}"/></svg>`,
  );
  write("manifest.webmanifest", JSON.stringify(manifest));
  write("sw.js", readFileSync(new URL("../offline/sw.js", import.meta.url)));
  // Some gateways rewrite served HTML. Use the exact built bytes when
  // installing and put the original HTML policy back on the cached response.
  const source = read("index.html").toString("utf8");
  const link = '<link rel="manifest" href="/manifest.webmanifest">';
  const shell = source.includes(link)
    ? source
    : source.replace("</head>", link + "</head>");
  write("index.html", shell);
  const binary = "assets/shell-" + digest(shell) + ".bin";
  write(binary, shell);
  const files = [];
  for (const path of readdirSync(dir, { recursive: true }).sort()) {
    if (
      !/^(?:(?:index\.html|manifest\.webmanifest|theme-init\.js|atlas-client\.js|sw\.js)|art\/[\w.-]+\.webp|assets\/[\w.-]+\.(?:js|css|json|svg|webp|png|woff2?|wav|bin)|campaign\/[\w.-]+\.json)$/.test(
        path,
      )
    )
      continue;
    if (path.startsWith("assets/shell-") && path !== binary) continue;
    const bytes = read(path);
    files.push({ url: "/" + path, bytes: bytes.length, sha256: digest(bytes) });
  }
  const version = digest(JSON.stringify(files));
  write("release.json", JSON.stringify({ version, files }));
  return { version, files };
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const { version, files } = release(process.argv[2] || "dist");
  console.log(
    `Amberstory ${version.slice(0, 12)} · ${files.length} verified files`,
  );
}
