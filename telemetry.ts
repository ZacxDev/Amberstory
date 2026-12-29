import { gameReport } from "./rival-report";
import { equipmentReport, reportBatch } from "./equipment-report.ts";
import type { World, Player } from "./world";

// Gameplay only. Never collect typed keys, room codes, page URLs or browser identity.
export const local = ["127.0.0.1", "localhost", "[::1]"].includes(
  location.hostname,
);
const preference = "maple.diagnostics";
export const logging = () =>
  local && localStorage.getItem(preference) !== "off";
const session = Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) =>
  n.toString(16).padStart(2, "0"),
).join("");
let queue: Record<string, unknown>[] = [];
export function toggleLogging() {
  localStorage.setItem(preference, logging() ? "off" : "on");
  if (!logging()) queue = [];
}
let sending = false;
async function flush() {
  if (sending || !queue.length || !logging()) return;
  const events = queue.splice(0, 24);
  sending = true;
  try {
    const response = await fetch("/game-events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(events),
      keepalive: true,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (!response.ok) throw Error();
  } catch {
    if (logging()) queue = events.concat(queue).slice(-96);
  } finally {
    sending = false;
  }
}
if (local) {
  setInterval(flush, 1000);
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) void flush();
  });
}
export function diagnostics(
  read: () => {
    w: World;
    p: Player;
    zoom: number;
    multi: boolean;
    speed?: number;
    paused?: boolean;
  },
  mode?: "campaign" | "playtest",
) {
  // Separate from the movement queue so a burst of events cannot split a report.
  if (mode && local && !navigator.webdriver) {
    let last = "",
      sent = 0,
      pending = false;
    const publish = async () => {
      if (!logging() || (document.hidden && sent !== 0) || pending) return;
      const { w, p, multi } = read();
      if (multi || !p.customized) return;
      const json = JSON.stringify({ mode, ...equipmentReport(p) });
      const now = Date.now();
      if (json === last && now - sent < 30000) return;
      const batch = reportBatch(json, session, w.t, now);
      if (!batch.length) return;
      pending = true;
      try {
        const response = await fetch("/game-events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "omit",
          referrerPolicy: "no-referrer",
          body: JSON.stringify(batch),
          keepalive: true,
        });
        if (response.ok) {
          last = json;
          sent = now;
        }
      } catch {
        // An offline game can retry on the next interval.
      } finally {
        pending = false;
      }
    };
    let reporting = false;
    const observe = async () => {
      if (reporting || !logging() || document.hidden) return;
      const { w, p, multi, speed, paused } = read();
      if (multi || w.pvp !== undefined || !p.customized) return;
      const report = gameReport(w,p,mode,speed,paused);
      let json=JSON.stringify(report);
      // Preserve the newest sample under the diagnostic transport limit.
      while(json.length>2400 && report.rivals.some(a=>a.events.length)){
        const oldest=report.rivals.filter(a=>a.events.length).sort((a,b)=>Number(a.events[0][0])-Number(b.events[0][0]))[0];
        oldest.events.shift();
        json=JSON.stringify(report);
      }
      const batch = reportBatch(json, session, w.t, Date.now()).map((part) => ({
        ...part,
        event: "game-v1",
      }));
      if (!batch.length) return;
      reporting = true;
      try {
        await fetch("/game-events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(batch),
          credentials: "omit",
          referrerPolicy: "no-referrer",
        });
      } catch {
        /* Local diagnostics resume on the next sample. */
      } finally {
        reporting = false;
      }
    };
    void observe();
    setInterval(observe, 10000);
    document.addEventListener("visibilitychange", observe);
    // Capture the restored outfit before the player switches back to chat.
    void publish();
    setInterval(publish, 2000);
    document.addEventListener("visibilitychange", publish);
  }
  let position = "",
    previous = "",
    lastTick = -100,
    notice = 0,
    harvest = -1,
    hits = 0;
  function log(event: string, details: Record<string, string | number> = {}) {
    if (!logging()) return;
    const { w, p, zoom, multi } = read();
    queue.push({
      session,
      event,
      at: Date.now(),
      tick: w.t,
      zone: p.zone,
      x: Math.round(p.x),
      y: Math.round(p.y),
      player: p.id,
      mode: multi ? "multi" : "solo",
      zoom,
      width: innerWidth,
      height: innerHeight,
      ...details,
    });
    if (queue.length > 96) queue.shift();
    if (event === "marker") void flush();
  }
  function sample() {
    if (!logging()) return;
    const { w, p } = read();
    if (position !== p.zone) {
      position = p.zone;
      log("enter");
      previous = "";
    }
    const loc = Math.round(p.x) + "," + Math.round(p.y);
    if (loc !== previous && (w.t - lastTick >= 10 || !p.target)) {
      log("move");
      lastTick = w.t;
      previous = loc;
    }
    if (harvest !== p.harvest) {
      if (harvest >= 0)
        log(w.nodes[harvest]?.ready ? "harvested" : "interrupted", {
          node: harvest,
          hits: w.nodes[harvest]?.hits ?? hits,
        });
      harvest = p.harvest;
      hits = 0;
    }
    const n = w.nodes[harvest];
    if (n && hits !== n.hits) {
      hits = n.hits;
      log("strike", { node: harvest, target: n.kind, tx: n.x, ty: n.y, hits });
    }
    if (p.until !== notice && p.notice) {
      notice = p.until;
      log("feedback", { result: p.notice });
    }
  }
  log("start");
  window.addEventListener("error", (e) =>
    log("error", { line: e.lineno, column: e.colno }),
  );
  window.addEventListener("unhandledrejection", () => log("unhandled"));
  return { log, sample };
}
