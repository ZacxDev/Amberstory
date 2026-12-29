import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";

// The downloadable HTML stays self-contained. Split only public report data,
// before adding any workstation-only links or desk configuration.
export function atlasSections(html: string) {
  const marker = '<script type="application/json" id="atlas-data">';
  const start = html.indexOf(marker);
  const end = html.indexOf("</script>", start);
  const images = new Map<string, Buffer>();
  const parts = new Map<string, { raw: string; gzip: Buffer }>();
  if (start < 0 || end < 0) return { html, parts, images };
  const offset = start + marker.length;
  const data = JSON.parse(html.slice(offset, end));
  for (const library of [data.icons, data.pictures]) {
    for (const [name, url] of Object.entries(library ?? {})) {
      if (typeof url !== "string" || !url.startsWith("data:image/webp;base64,"))
        continue;
      const bytes = Buffer.from(url.split(",")[1], "base64");
      const path =
        "/atlas/art/" +
        createHash("sha256").update(bytes).digest("hex") +
        ".webp";
      images.set(path, bytes);
      library[name] = path;
    }
  }
  const snapshot = data.snapshot;
  const sections: Record<string, string> = {};
  for (const key of ["health", "automatic", "rivalStudy"]) {
    if (!snapshot[key]) continue;
    const raw = JSON.stringify(snapshot[key]);
    const hash = createHash("sha256").update(raw).digest("hex");
    const path = "/atlas/section/" + hash;
    parts.set(path, { raw, gzip: gzipSync(raw, { level: 2 }) });
    sections[key] = path;
    delete snapshot[key];
  }
  snapshot.sections = sections;
  const raw = JSON.stringify(data).replaceAll("<", "\\u003c");
  parts.set("/atlas/index.json", { raw, gzip: gzipSync(raw) });
  return { html: html.slice(0, offset) + raw + html.slice(end), parts, images };
}
