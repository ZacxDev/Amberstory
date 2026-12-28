// Installation is optional and begins after the first playable scene. The
// simulation, controls and save loaders never await network or storage here.
const supported =
  import.meta.env.PROD &&
  isSecureContext &&
  "serviceWorker" in navigator &&
  "caches" in window;
const connection = (
  navigator as Navigator & {
    connection?: EventTarget & {
      saveData?: boolean;
      metered?: boolean;
      type?: string;
    };
  }
).connection;
const limited = () =>
  connection?.saveData ||
  connection?.metered ||
  connection?.type === "cellular";
const atlasPath = "/atlas/public.html";
const pausedKey = "amberstory.downloads.paused";
let paused = false;
try {
  paused = localStorage.getItem(pausedKey) === "1";
} catch {
  /* stay in memory */
}
let status = "Checking installation…",
  atlas = "Download Atlas",
  busy = false;
let current: ServiceWorkerRegistration | undefined;
const versionOf = (worker?: ServiceWorker | null) =>
  worker && new URL(worker.scriptURL).searchParams.get("v");
const ready = () =>
  versionOf(current?.active) ? "Solo and F8 ready offline" : "Online play only";

export function downloadPanel() {
  if (!supported)
    return "<small>Offline installation unavailable in this browser.</small>";
  return `<div class="settings-box">
    <h3>Offline play</h3>
    <div data-download-status role="status">${status}</div>
    <small>Multiplayer requires a connection. Automatic downloads wait on detected metered networks.</small>
    <div class="settings-tools">
      <button data-download="pause">${paused ? "Resume automatic downloads" : "Pause automatic downloads"}</button>
      <button data-download="check">Check now</button>
      <button data-download="atlas">${atlas}</button>
    </div>
  </div>`;
}
function display(text = status) {
  status = text;
  for (const [selector, label] of [
    ["[data-download-status]", status],
    [
      "[data-download=pause]",
      paused ? "Resume automatic downloads" : "Pause automatic downloads",
    ],
    ["[data-download=atlas]", atlas],
  ]) {
    const element = document.querySelector(selector);
    if (element) element.textContent = label;
  }
}
function observe(worker: ServiceWorker) {
  function update() {
    if (worker.state === "activated") display("Solo and F8 ready offline");
    if (
      worker.state === "installed" &&
      !new URL(worker.scriptURL).searchParams.has("repair")
    )
      display("Update ready. Close all game tabs to switch versions.");
    if (worker.state === "redundant")
      display(
        ready() +
          (paused
            ? " · Downloads paused"
            : " · Download interrupted, retry later"),
      );
  }
  worker.addEventListener("statechange", update);
  update();
}

async function check(force = false) {
  if (busy) return;
  busy = true;
  try {
    current = await navigator.serviceWorker.getRegistration("/");
    if (current?.installing) {
      observe(current.installing);
      return;
    }
    if (current?.waiting) {
      display("Update ready. Close all game tabs to switch versions.");
      return;
    }
    if (!navigator.onLine) return display(ready() + " · Offline");
    if (!force && (paused || limited()))
      return display(
        ready() + (paused ? " · Downloads paused" : " · Metered network"),
      );
    display(ready() + " · Checking for updates");
    const response = await fetch("/release.json", {
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw Error();
    const { version, files } = await response.json();
    if (!/^[a-f0-9]{64}$/.test(version)) throw Error();
    const repair = versionOf(current?.active) === version;
    // Explicit checks also hash all cached files. Routine launches only check metadata.
    if (repair && !force) {
      const stored = await caches.match("/release.json", {
        cacheName: "amberstory-game-v1-" + version,
      });
      const record = await stored?.json().catch(() => null);
      if (
        record?.version === version &&
        JSON.stringify(record.files) === JSON.stringify(files)
      ) {
        display(ready());
        return;
      }
    }
    if (!force && (paused || limited()))
      return display(ready() + " · Downloads paused");
    display(ready() + (repair ? " · Checking files" : " · Download starting"));
    current = await navigator.serviceWorker.register(
      "/sw.js?v=" + version + (repair ? "&repair=" + Date.now() : ""),
      {
        scope: "/",
        updateViaCache: "none",
      },
    );
    if (current.installing) observe(current.installing);
    else display(ready());
  } catch {
    display(ready() + " · Update check unavailable");
  } finally {
    busy = false;
  }
}
async function saveAtlas() {
  if (atlas === "Downloading…") return;
  atlas = "Downloading…";
  display();
  try {
    const response = await fetch(atlasPath, {
      credentials: "omit",
      redirect: "error",
    });
    if (
      !response.ok ||
      !response.headers.get("content-type")?.startsWith("text/html")
    )
      throw Error();
    const store = await caches.open("amberstory-public-atlas-v1");
    await store.put(atlasPath, response);
    atlas = "Update offline Atlas";
  } catch {
    atlas = "Retry Atlas download";
  }
  display();
}
function stop() {
  const worker = current?.installing;
  worker?.postMessage({ type: "amberstory:pause", version: versionOf(worker) });
}
export function bindDownloads(dialog: HTMLDialogElement) {
  if (!supported) return;
  dialog.addEventListener("click", (e) => {
    const action = (e.target as HTMLElement).closest<HTMLElement>(
      "[data-download]",
    )?.dataset.download;
    if (!action) return;
    e.stopPropagation();
    if (action === "atlas") void saveAtlas();
    if (action === "check") void check(true);
    if (action === "pause") {
      paused = !paused;
      try {
        localStorage.setItem(pausedKey, paused ? "1" : "0");
      } catch {
        /* use memory */
      }
      if (paused) {
        stop();
        display(ready() + " · Downloads paused");
      } else {
        display();
        void check();
      }
    }
  });
  navigator.serviceWorker.addEventListener("message", (event) => {
    const { type, received, total, version } = event.data ?? {};
    if (
      type !== "amberstory:download" ||
      version !== versionOf(current?.installing)
    )
      return;
    const percent = Math.round((100 * received) / total);
    display(
      ready() +
        " · Downloading " +
        percent +
        "% of " +
        Math.ceil(total / 1e6) +
        " MB",
    );
  });
  window.addEventListener(
    "amberstory:playable",
    () => {
      if (
        navigator.serviceWorker.controller &&
        versionOf(navigator.serviceWorker.controller)
      )
        display("Solo and F8 ready offline");
      setTimeout(() => void check(), 2500);
      setInterval(() => void check(), 20 * 60 * 1000);
      window.addEventListener("online", () => void check());
      window.addEventListener("offline", () => display(ready() + " · Offline"));
      connection?.addEventListener("change", () =>
        limited() ? stop() : void check(),
      );
      void caches
        .match(atlasPath, { cacheName: "amberstory-public-atlas-v1" })
        .then((hit) => {
          if (hit) {
            atlas = "Update offline Atlas";
            display();
          }
        })
        .catch(() => {});
    },
    { once: true },
  );
}
