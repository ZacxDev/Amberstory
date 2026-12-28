import { linkTerrain } from "./terrain-state.ts";
import { createHash, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import { WorldStore, StoreError, type RoomInfo } from "./world-store.ts";
import { worldPatch, viewFor } from "./world-wire.ts";
import { forHosting, setPresence } from "./multiplayer.ts";
import { advanceWorld } from "./sleep.ts";
import { world, command, type World } from "./world.ts";
import { playerActivity } from "./activity.ts";
import { enemiesFor } from "./rescue.ts";
import { drain } from "./feedback.ts";
import { nodeChanges } from "./node-updates.ts";
import { decodeRun } from "./playtest.ts";

const maxPayload = 2_100_000;
type Client = {
  id: number;
  patches: boolean;
  last?: object;
  baseline: number;
  alive: boolean;
};
type Room = {
  code: string;
  state: World;
  clients: Map<WebSocket, Client>;
  members: RoomInfo["members"];
  saved: number;
};
const hash = (s: string) => createHash("sha256").update(s).digest();
export const loopback = (req: IncomingMessage) =>
  ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
    req.socket.remoteAddress ?? "",
  ) && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? "");
function requireLocalOrKey(req: IncomingMessage, key: unknown, secret: string) {
  if (!secret && loopback(req)) return;
  if (
    !secret ||
    typeof key !== "string" ||
    !timingSafeEqual(hash(key), hash(secret))
  )
    throw new StoreError("A valid host key is required to create a world.");
}
function send(res: ServerResponse, body: object, status = 200) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(body));
}
async function readBody(req: IncomingMessage) {
  if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"] ?? ""))
    throw new StoreError("Expected JSON.");
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > maxPayload) throw new StoreError("World upload exceeds 2 MB.");
    parts.push(part);
  }
  try {
    const data = JSON.parse(Buffer.concat(parts).toString("utf8"));
    if (data && typeof data === "object" && !Array.isArray(data)) return data;
  } catch {}
  throw new StoreError("Invalid request.");
}

export function copyCampaign(state: unknown) {
  if (state === undefined) return world(undefined, true);
  try {
    // Use the same schema as isolated checkpoint imports, including item UID
    // and material validation. Never deserialize a playtest wrapper or room.
    // Solo worlds use live randomness and omit the deterministic test seed.
    // The checkpoint validator needs an integer, but hosted worlds must not
    // inherit playtest loot or developer controls.
    if (!state || typeof state !== "object") throw Error("Invalid world");
    const w = decodeRun(
      JSON.stringify({
        world: Object.assign({ seed: 0 }, forHosting(state as World)),
        scenario: "fresh",
        speed: 1,
        paused: true,
        version: 1,
      }),
    ).world;
    const hero = w.players[0];
    if (
      !hero.campaign ||
      !hero.customized ||
      hero.bot ||
      !w.players[1].bot ||
      w.pvp !== undefined
    )
      throw Error("Not a campaign");
    w.seed = undefined;
    w.pvp = false;
    delete hero.offline;
    setPresence(w, new Set());
    return w;
  } catch {
    throw new StoreError(
      "Could not validate this campaign. Your solo save is unchanged.",
    );
  }
}
export function worldService(filename: string) {
  const store = new WorldStore(filename);
  const rooms = new Map<string, Room>();
  const publicOrigin = process.env.MAPLE_PUBLIC_ORIGIN || "";
  const publishKey = process.env.MAPLE_PUBLISH_KEY || "";
  const hostKey = process.env.MAPLE_HOST_KEY || "";
  if (
    publicOrigin &&
    (new URL(publicOrigin).origin !== publicOrigin ||
      !publicOrigin.startsWith("https://"))
  )
    throw Error("Invalid public origin");
  const capacity = Number(process.env.MAPLE_WORLD_LIMIT || 200);
  const sockets = new WebSocketServer({
    noServer: true,
    maxPayload: 2048,
    perMessageDeflate: {
      serverNoContextTakeover: true,
      clientNoContextTakeover: true,
      threshold: 1024,
      zlibDeflateOptions: { level: 3 },
      concurrencyLimit: 4,
    },
  });
  let nextEnemy = 1;
  const online = (r: Room) => new Set([...r.clients.values()].map((c) => c.id));
  function save(r: Room) {
    store.save(r.code, r.state);
    r.saved = Date.now();
  }
  function open(code: string) {
    let r = rooms.get(code);
    if (!r) {
      const state = store.load(code);
      setPresence(state, new Set());
      r = {
        state,
        code,
        clients: new Map(),
        members: store.info(code).members,
        saved: Date.now(),
      };
      rooms.set(code, r);
    }
    return r;
  }
  function disconnect(r: Room, s: WebSocket) {
    if (!r.clients.delete(s)) return;
    setPresence(r.state, online(r));
    try {
      save(r);
      if (!r.clients.size) rooms.delete(r.code);
    } catch {
      console.error("Could not save a disconnected world. Will retry.");
    }
  }
  function evict(r: Room, id: number, reason: string) {
    for (const [s, c] of r.clients)
      if (c.id === id) {
        disconnect(r, s);
        s.close(1008, reason);
      }
  }
  function presence(info: RoomInfo) {
    const r = rooms.get(info.room);
    return { ...info, online: r ? [...online(r)] : [] };
  }
  function allowed(req: IncomingMessage) {
    const origin = req.headers.origin;
    if (!req.headers.host) return false;
    if (!origin) return true; // CLI tests and server-to-server publishing still require authorization
    if (!/^https?:\/\//.test(origin)) return false;
    return (
      new URL(origin).host === req.headers.host &&
      (loopback(req) || origin === publicOrigin)
    );
  }
  const budgets = new Map<string, { until: number; n: number }>();
  function underLimit(req: IncomingMessage) {
    const now = Date.now(),
      ip = req.socket.remoteAddress ?? "";
    let b = budgets.get(ip);
    if (!b || b.until < now) {
      b = { until: now + 60000, n: 0 };
      budgets.set(ip, b);
    }
    return ++b.n <= 240;
  }
  async function api(req: IncomingMessage, res: ServerResponse) {
    try {
      if (!allowed(req))
        return send(res, { error: "Origin not allowed." }, 403);
      const canPublish = !!publicOrigin && loopback(req) && !!publishKey;
      if (req.url === "/api/config" && req.method === "GET")
        return send(res, {
          publicOrigin,
          canPublish,
          requiresHostKey: !!hostKey || !loopback(req),
        });
      if (req.method !== "POST" || !req.url?.startsWith("/api/worlds/"))
        return send(res, { error: "Not found." }, 404);
      if (!underLimit(req))
        return send(
          res,
          { error: "Too many requests. Try again shortly." },
          429,
        );
      const action = req.url.slice("/api/worlds/".length);
      const d = await readBody(req);
      const code = d.room;
      if (action === "publish") {
        if (!canPublish || !req.headers.origin || !loopback(req))
          throw new StoreError("Online hosting unavailable.");
        const response = await fetch(publicOrigin + "/api/worlds/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: d.name,
            state: d.state,
            hostKey: publishKey,
          }),
          redirect: "error",
          signal: AbortSignal.timeout(20000),
        });
        if (!response.ok)
          throw new StoreError(
            "Online copy failed. Verify the campaign and hosting configuration.",
          );
        return send(res, (await response.json()) as object);
      }
      if (action === "create") {
        requireLocalOrKey(req, d.hostKey, hostKey);
        if (store.count() >= capacity)
          throw new StoreError("This server is at its world limit.");
        return send(res, store.create(copyCampaign(d.state), d.name));
      }
      if (action === "preview")
        return send(res, presence(store.preview(d.code)));
      if (action === "join") {
        const info = store.preview(d.code),
          r = rooms.get(info.room);
        if (r) save(r);
        const grant = store.join(d.code, d.name);
        if (r) {
          const town = store.load(r.code).players[grant.id];
          r.state.players.push(town);
          linkTerrain([town], r.state.terrain);
          r.members = store.info(r.code).members;
          setPresence(r.state, online(r));
        }
        return send(res, grant);
      }
      if (action === "recover") {
        const grant = store.recover(code, d.recovery),
          r = rooms.get(code);
        if (r) evict(r, grant.id, "Access moved to a new browser.");
        return send(res, grant);
      }
      const id = store.authenticate(code, d.token);
      if (action === "info") return send(res, presence(store.info(code)));
      if (id !== 0)
        return send(
          res,
          { error: "Only the owner may manage this world." },
          403,
        );
      const r = rooms.get(code);
      switch (action) {
        case "invite":
          return send(res, { code: store.invite(code) });
        case "revoke":
          store.revoke(code);
          break;
        case "remove":
          store.remove(code, d.id);
          if (r) {
            evict(r, d.id, "Your membership was removed.");
            r.members = store.info(code).members;
          }
          break;
        case "pvp": {
          if (typeof d.enabled !== "boolean")
            throw new StoreError("Choose a PvP setting.");
          const state = r?.state ?? store.load(code);
          state.pvp = d.enabled;
          store.save(code, state);
          break;
        }
        case "backups":
          return send(res, { backups: store.backups(code) });
        case "restore": {
          if (r) save(r);
          const state = store.restore(code, d.id);
          if (r) {
            // Never let a closing socket write its stale world over the restore.
            const peers = [...r.clients.keys()];
            r.clients.clear();
            rooms.delete(code);
            for (const s of peers) s.close(1012, "World restored");
          }
          setPresence(state, new Set());
          store.save(code, state);
          break;
        }
        default:
          return send(res, { error: "Unknown world action." }, 404);
      }
      send(res, { ok: true });
    } catch (error) {
      if (error instanceof StoreError)
        return send(res, { error: error.message }, 400);
      console.error(
        "World request failed.",
        error instanceof Error ? error.name : "error",
      );
      send(res, { error: "World service unavailable." }, 503);
    }
  }
  function frame(
    r: Room,
    s: WebSocket,
    c: Client,
    impacts: ReturnType<typeof drain>,
    changes: number[],
    initial = false,
  ) {
    const w = r.state,
      id = c.id,
      actor = w.players[id];
    const { nodes, ...view } = viewFor(w, id);
    const info = {
      members: r.members,
      online: [...online(r)],
      activity: playerActivity(actor, w.t),
      impacts: impacts.filter((e) => e.owner === undefined || e.owner === id),
    };
    if (c.patches) {
      // Diff plain JSON rather than live objects with getters and shared references.
      const next = JSON.parse(JSON.stringify(view));
      if (!initial && c.last && Date.now() - c.baseline < 15000) {
        s.send(
          JSON.stringify({ ...info, changes, patch: worldPatch(c.last, next) }),
        );
        c.last = next;
        return;
      }
      c.baseline = Date.now();
      c.last = next;
    }
    s.send(
      JSON.stringify(
        initial
          ? { ...info, id, state: { ...view, nodes } }
          : { ...info, changes, state: view },
      ),
    );
  }
  function enemies(state: World) {
    for (const p of state.players)
      for (const enemy of enemiesFor(state, p)) enemy.networkId ??= nextEnemy++;
  }
  sockets.on("connection", (s, req) => {
    const room =
      new URL(req.url!, "http://localhost").searchParams.get("room") || "";
    let r: Room | undefined, client: Client | undefined;
    const timer = setTimeout(() => s.close(1008, "Membership required."), 8000);
    let count = 0,
      last = Date.now();
    s.on("error", () => s.terminate());
    s.on("pong", () => {
      if (client) client.alive = true;
    });
    s.on("close", () => {
      clearTimeout(timer);
      if (r) disconnect(r, s);
    });
    s.on("message", (buf) => {
      if (s.readyState !== WebSocket.OPEN) return;
      if (Date.now() - last > 1000) {
        count = 0;
        last = Date.now();
      }
      if (++count > 75) return s.close(1008, "Too many actions.");
      try {
        const c = JSON.parse(buf.toString());
        if (!client) {
          const id = store.authenticate(room, c.token);
          clearTimeout(timer);
          r = open(room);
          client = {
            id,
            patches: c.patches === true,
            alive: true,
            baseline: 0,
          };
          r.clients.set(s, client);
          for (const [other, member] of r.clients)
            if (other !== s && member.id === id) {
              r.clients.delete(other);
              other.close(1008, "This player opened the world elsewhere.");
            }
          setPresence(r.state, online(r));
          enemies(r.state);
          frame(r, s, client, [], [], true);
          return;
        }
        if (!r || !r.clients.has(s)) return;
        if (c.op === "ping" && Number.isFinite(c.at)) {
          s.send(JSON.stringify({ pong: c.at }));
          return;
        }
        if (
          typeof c.op !== "string" ||
          c.op.length > 48 ||
          typeof (c.key ?? "") !== "string" ||
          c.key?.length > 200 ||
          /[<>"&]/.test(c.key ?? "")
        )
          return;
        command(r.state, r.state.players[client.id], c);
      } catch {
        s.close(
          1008,
          client
            ? "Invalid game action."
            : "Membership unavailable. Use your recovery code.",
        );
      }
    });
  });
  let pulse = Date.now();
  const interval = setInterval(() => {
    const now = Date.now(),
      heartbeat = now - pulse > 15000;
    if (heartbeat) {
      pulse = now;
      for (const [key, b] of budgets) if (now > b.until) budgets.delete(key);
    }
    for (const r of rooms.values()) {
      try {
        if (!r.clients.size) {
          if (now - r.saved >= 5000) {
            save(r);
            rooms.delete(r.code);
          }
          continue;
        }
        advanceWorld(r.state, online(r));
        if (now - r.saved >= 5000) save(r);
        if (
          r.state.t % 2 &&
          !r.state.players.some((p) => !p.bot && p.sleepVote) &&
          !heartbeat
        )
          continue;
        enemies(r.state);
        const impacts = drain(r.state),
          changes = nodeChanges(r.state.nodes);
        for (const [s, c] of r.clients) {
          if (heartbeat) {
            if (!c.alive) {
              s.terminate();
              continue;
            }
            c.alive = false;
            s.ping();
          }
          if (s.readyState === WebSocket.OPEN && s.bufferedAmount < 64000)
            frame(r, s, c, impacts, changes);
        }
      } catch {
        console.error("World paused after a simulation or persistence error.");
        for (const s of r.clients.keys()) s.close(1011, "World unavailable.");
      }
    }
  }, 50);
  return {
    api,
    attach(server: import("node:http").Server) {
      server.on("upgrade", (req, socket, head) => {
        try {
          if (
            !req.url?.startsWith("/play?") ||
            !allowed(req) ||
            !underLimit(req) ||
            sockets.clients.size >= 96
          ) {
            socket.destroy();
            return;
          }
          sockets.handleUpgrade(req, socket, head, (s) =>
            sockets.emit("connection", s, req),
          );
        } catch {
          socket.destroy();
        }
      });
    },
    shutdown() {
      clearInterval(interval);
      for (const s of sockets.clients) s.terminate();
      for (const r of rooms.values()) {
        r.clients.clear();
        setPresence(r.state, new Set());
        save(r);
      }
      rooms.clear();
      store.close();
    },
  };
}
