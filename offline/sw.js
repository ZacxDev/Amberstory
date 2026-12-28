// Each worker owns exactly one release. The browser activates a completed
// update only after the old tabs close. No save or live room state is cached.
const prefix = "amberstory-game-v1-";
const version = new URL(self.location.href).searchParams.get("v");
const generation = (worker) =>
  worker && new URL(worker.scriptURL).searchParams.get("v");
const cacheName = prefix + version;
const metadata = "/release.json";
const atlasName = "amberstory-public-atlas-v1";
const atlasPath = "/atlas/public.html";
const hash = async (data) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
const verify = async (entry, response) => {
  if (!response?.ok || response.redirected) return false;
  const body = await response
    .clone()
    .arrayBuffer()
    .catch(() => null);
  return (
    !!body &&
    body.byteLength === entry.bytes &&
    (await hash(body)) === entry.sha256
  );
};
const staticPath = (path) =>
  /^\/(?:index\.html|manifest\.webmanifest|atlas-client\.js|theme-init\.js|(?:campaign|art|assets)\/[\w.-]+)$/.test(
    path,
  );
const options = { credentials: "omit", redirect: "error" };

async function download(entry, signal) {
  const html = entry.url === "/index.html";
  const url = html ? "/assets/shell-" + entry.sha256 + ".bin" : entry.url;
  for (const cache of ["default", "reload"]) {
    const response = await fetch(url, {
      ...options,
      signal,
      cache,
      priority: "low",
    });
    if (!(await verify(entry, response))) continue;
    if (!html) return response;
    // Keep the production document policy, including the frame restrictions.
    const headers = new Headers(response.headers);
    headers.set("Content-Type", "text/html; charset=utf-8");
    headers.set("Cache-Control", "no-store");
    headers.delete("Content-Encoding");
    headers.delete("Content-Length");
    return new Response(response.body, { headers });
  }
  throw Error("Release changed during download: " + url);
}

const stop = new AbortController();
self.addEventListener("message", (event) => {
  if (event.data?.type === "amberstory:pause" && event.data.version === version)
    stop.abort();
});
async function tellClients(message) {
  const windows = await self.clients.matchAll({
    includeUncontrolled: true,
    type: "window",
  });
  for (const client of windows)
    client.postMessage({ type: "amberstory:download", version, ...message });
}

async function stage() {
  const signal = stop.signal;
  const { files } = await (
    await fetch(metadata, { ...options, signal, cache: "no-store" })
  ).json();
  if ((await hash(new TextEncoder().encode(JSON.stringify(files)))) !== version)
    throw Error("Release changed before download");
  const pending = files.filter(
    (f) => staticPath(f.url) && !f.url.startsWith("/assets/shell-"),
  );
  if (!pending.some((f) => f.url === "/index.html"))
    throw Error("Missing shell");
  const previous = generation(self.registration.active);
  const old =
    previous && previous !== version
      ? await caches.open(prefix + previous)
      : null;
  const target = await caches.open(cacheName);
  const partial = new Set(
    (await target.keys()).map((r) => new URL(r.url).pathname),
  );
  const total = pending.reduce((n, f) => n + f.bytes, 0);
  let received = 0,
    last = 0;
  async function transfer() {
    while (pending.length && !signal.aborted) {
      const file = pending.pop();
      // Retry after an interruption without requesting already verified files.
      const saved = partial.has(file.url) && (await target.match(file.url));
      if (!saved || !(await verify(file, saved))) {
        const prior = old && (await old.match(file.url));
        const response =
          prior && (await verify(file, prior))
            ? prior
            : await download(file, signal);
        await target.put(file.url, response);
      }
      received += file.bytes;
      if (Date.now() - last > 400 || received === total) {
        last = Date.now();
        await tellClients({ received, total });
      }
    }
  }
  try {
    await Promise.all([transfer(), transfer(), transfer(), transfer()]);
    signal.throwIfAborted();
    await target.put(metadata, Response.json({ version, files, previous }));
  } catch (error) {
    stop.abort();
    throw error;
  }
  // Retire the earlier root Workbox worker without deleting unrelated caches.
  // Never take over an existing Amberstory session mid-update.
  // Verifying the exact active version repairs its files in place.
  if (!previous || previous === version) await self.skipWaiting();
}
self.addEventListener("install", (event) => {
  // A browser updating an old /sw.js registration has no release query yet.
  // Replace its stale interceptors with a pass-through until the game registers.
  event.waitUntil(version ? stage() : self.skipWaiting());
});
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      if (version && !new URL(self.location.href).searchParams.has("repair")) {
        const current = await caches.open(cacheName);
        const { previous } = await (await current.match(metadata)).json();
        for (const key of await caches.keys()) {
          if (
            key.startsWith(prefix) &&
            key !== cacheName &&
            key !== prefix + previous
          )
            await caches.delete(key);
        }
      }
      await self.clients.claim();
    })(),
  ),
);

async function serve(path, request) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(path);
  if (hit) return hit;
  const record = await cache.match(metadata);
  // Allow the current app to boot from the server after browser eviction.
  // A post-launch release check will replace any missing cache metadata.
  const release = await record?.json().catch(() => null);
  const file =
    Array.isArray(release?.files) && release.files.find((f) => f.url === path);
  if (!file) return fetch(request);
  const restored = await download(file);
  await cache.put(path, restored.clone()).catch(() => {});
  return restored;
}
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (!version || request.method !== "GET" || request.headers.has("Range"))
    return;
  const { origin, pathname } = new URL(request.url);
  if (origin !== self.location.origin) return;
  if (pathname === "/atlas") {
    event.respondWith(
      (async () => {
        let online;
        try {
          online = await fetch(request);
          if (online.status < 500) return online;
        } catch {
          /* use the explicitly downloaded public edition */
        }
        const offline = await caches.match(atlasPath, { cacheName: atlasName });
        return offline || online || Response.error();
      })(),
    );
    return;
  }
  const path = pathname === "/" ? "/index.html" : pathname;
  if (staticPath(path)) event.respondWith(serve(path, request));
});
