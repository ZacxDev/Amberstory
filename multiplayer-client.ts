import type { World, Command } from "./world.ts";
import type { Impact } from "./feedback.ts";
import type { Activity } from "./activity.ts";

export type Grant = {
  room: string;
  id: number;
  token: string;
  recovery: string;
};
export type Member = { id: number; name: string };
export type Presence = { members: Member[]; online: number[] };
export type Info = Presence & {
  room: string;
  name: string;
  pvp: boolean;
  day: number;
  inviteActive: boolean;
};
export type Snapshot = Partial<Presence> & {
  state: World;
  patch?: import("./world-wire.ts").Patch;
  id?: number;
  impacts?: Impact[];
  changes?: number[];
  activity?: Activity;
};
export type Config = {
  publicOrigin: string;
  requiresHostKey: boolean;
  canPublish: boolean;
};
export const roomId = /^[a-f0-9]{16}$/;
const keyPrefix = "maple.membership.1.";
export const playerName = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'’-]{0,23}$/u;
export const namesOnline = new Map<number, string>();
export const cleanName = (value: string) =>
  value.normalize("NFC").trim().replace(/ +/g, " ");

export function remember(storage: Storage, grant: Grant, name: string) {
  storage.setItem(keyPrefix + grant.room, JSON.stringify({ ...grant, name }));
}
export function membership(storage: Storage, room: string) {
  if (!roomId.test(room)) return;
  try {
    const item = JSON.parse(storage.getItem(keyPrefix + room) ?? "null");
    if (
      item?.room === room &&
      [0, 2, 3].includes(item.id) &&
      typeof item.name === "string" &&
      typeof item.token === "string" &&
      item.token.length &&
      typeof item.recovery === "string" &&
      item.recovery.length
    )
      return item as Grant & { name: string };
  } catch {
    /* Leave any unreadable entries untouched for recovery. */
  }
}
export function memberships(storage: Storage) {
  return Object.keys(storage)
    .filter((k) => k.startsWith(keyPrefix))
    .flatMap((k) => membership(storage, k.slice(keyPrefix.length)) ?? []);
}

// No auth material in the URL, request referrer, WebSocket path or diagnostics.
export async function request<T>(action: string, body?: object): Promise<T> {
  const response = await fetch(body ? "/api/worlds/" + action : "/api/config", {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    referrerPolicy: "no-referrer",
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(25000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw Error(data?.error || "World service unavailable. Try again.");
  return data;
}

export function auth(grant: Grant) {
  return { room: grant.room, token: grant.token };
}
export function roomURL(room: string) {
  return "/?room=" + encodeURIComponent(room);
}
export function inviteURL(code: string, origin: string) {
  return origin + "/#join=" + encodeURIComponent(code);
}
export const trustedLocal = (origin: string) =>
  ["http://127.0.0.1:5174", "http://localhost:5174"].includes(origin);

export type Connection = "connecting" | "online" | "waiting" | "denied";
export class MultiplayerClient {
  private socket?: WebSocket;
  private retryTimer?: number;
  private heartbeat?: number;
  private failures = 0;
  private lastHeard = 0;
  private state: Connection = "connecting";
  constructor(
    private grant: Grant,
    private snapshot: (data: Snapshot) => void,
    private status: (state: Connection, message: string) => void,
    private latency: (ms: number) => void,
  ) {}
  private change(state: Connection, message: string) {
    this.state = state;
    this.status(state, message);
  }
  send(command: Command) {
    // Never buffer actions for playback after a reconnect.
    if (this.socket?.readyState === WebSocket.OPEN && this.state === "online")
      this.socket.send(JSON.stringify(command));
  }
  disconnect() {
    clearTimeout(this.retryTimer);
    clearInterval(this.heartbeat);
    const old = this.socket;
    this.socket = undefined;
    old?.close();
  }
  connect() {
    this.disconnect();
    this.change("connecting", "Connecting…");
    const url = new URL("/play", location.origin);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    url.searchParams.set("room", this.grant.room);
    const socket = (this.socket = new WebSocket(url));
    let ready = false;
    this.lastHeard = performance.now();
    const pulse = () => {
      if (socket !== this.socket) return;
      if (performance.now() - this.lastHeard > 18000) {
        this.disconnect();
        this.retry();
      } else if (ready && socket.readyState === WebSocket.OPEN)
        socket.send(JSON.stringify({ op: "ping", at: performance.now() }));
    };
    this.heartbeat = window.setInterval(pulse, 5000);
    socket.onopen = () => {
      if (socket === this.socket)
        socket.send(JSON.stringify({ token: this.grant.token, patches: true }));
    };
    socket.onmessage = (event) => {
      if (socket !== this.socket) return;
      this.lastHeard = performance.now();
      const data = JSON.parse(event.data);
      if (typeof data.pong === "number") {
        this.latency(Math.max(0, Math.round(performance.now() - data.pong)));
        return;
      }
      if (!data.state && !data.patch) return;
      if (!ready) {
        if (
          data.id !== this.grant.id ||
          !data.state?.players?.[data.id] ||
          !data.state.nodes
        ) {
          this.disconnect();
          this.change(
            "denied",
            "This town could not be loaded. Check your membership.",
          );
          return;
        }
        ready = true;
        this.failures = 0;
        this.change("online", "Connected");
        pulse();
      }
      this.snapshot(data);
    };
    socket.onclose = (event) => {
      if (socket !== this.socket) return;
      this.disconnect();
      if (event.code === 1008)
        this.change("denied", event.reason || "Membership unavailable.");
      else this.retry();
    };
  }
  private retry() {
    const seconds = Math.min(20, 2 ** this.failures++);
    this.change("waiting", "Connection lost. Retrying in " + seconds + "s…");
    this.retryTimer = window.setTimeout(() => this.connect(), seconds * 1000);
  }
}
