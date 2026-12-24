import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, closeSync, openSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { timeAt } from "./clock.ts";
import { joinTown } from "./multiplayer.ts";
import { restoreRoute, routeSnapshot } from "./resident-routing.ts";
import { restoreWorld, type World } from "./world.ts";

export class StoreError extends Error {}
export type Grant = {
  room: string;
  id: number;
  token: string;
  recovery: string;
};
export type RoomInfo = {
  room: string;
  name: string;
  members: { id: number; name: string }[];
  pvp: boolean;
  day: number;
  inviteActive: boolean;
};

const backupDelay = 5 * 60_000;
const backupLimit = 6;
const credential = (bytes = 32) => randomBytes(bytes).toString("base64url");
function digest(value: string) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{32,43}$/.test(value))
    throw new StoreError("Invalid or expired code.");
  return createHash("sha256").update(value).digest("hex");
}
function displayName(value: string) {
  const name =
    typeof value === "string"
      ? value.normalize("NFC").trim().replace(/ +/g, " ")
      : "";
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'’-]{0,23}$/u.test(name))
    throw new StoreError(
      "Use 1–24 characters, starting with a letter or number.",
    );
  return name;
}
function checkRoster(state: World, seats: number) {
  if (
    !Number.isSafeInteger(state.t) ||
    state.t < 0 ||
    state.players.length !== seats ||
    !state.players.every((p, i) => p.id === i && p.bot === (i === 1))
  )
    throw new StoreError("This save does not match the world's players.");
}
function serialize(state: World) {
  // Network targets are scoped to a running server. Resident detours, unlike
  // those targets, are part of the world even though held in a WeakMap.
  return JSON.stringify(
    {
      state: { ...state, pvp: state.pvp ?? false },
      founders: state.players.map(p=>p.founder?routeSnapshot(p.founder):null),
      routes: state.players.map((p) => p.residents.map(routeSnapshot)),
    },
    (k, v) => (k === "networkId" ? undefined : v),
  );
}
function deserialize(raw: string) {
  const { state, routes, founders } = JSON.parse(raw);
  const w = restoreWorld(state);
  w.players.forEach((p,i)=>{if(p.founder && founders?.[i])restoreRoute(p.founder,founders[i]);});
  w.players.forEach((p, i) =>
    p.residents.forEach((r, j) => restoreRoute(r, routes?.[i]?.[j])),
  );
  return w;
}
const hiddenRoom = () => new StoreError("World unavailable.");

// The server authenticates owner-only management requests. Membership rows
// never enter a World or its backups. Restoring cannot revive old credentials.
export class WorldStore {
  private readonly db: DatabaseSync;
  constructor(filename: string) {
    if (filename !== ":memory:") {
      mkdirSync(dirname(filename), { recursive: true, mode: 0o700 });
      closeSync(openSync(filename, "a", 0o600));
    }
    const db = (this.db = new DatabaseSync(filename));
    db.exec(`
    -- Snapshot inserts can spill SQLite temp tables onto an otherwise
    -- read-only container filesystem. Persistent writes still use WAL.
    PRAGMA temp_store = MEMORY;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    CREATE TABLE IF NOT EXISTS worlds (
     room TEXT PRIMARY KEY, state TEXT NOT NULL, seats INTEGER NOT NULL CHECK(seats BETWEEN 2 AND 4),
     pvp INTEGER NOT NULL, day INTEGER NOT NULL, invite TEXT UNIQUE
    ) STRICT;
    CREATE TABLE IF NOT EXISTS members (
     room TEXT NOT NULL REFERENCES worlds(room), id INTEGER NOT NULL CHECK(id IN(0,2,3)),
     name TEXT NOT NULL, token TEXT, recovery TEXT, PRIMARY KEY(room,id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS snapshots (
     id INTEGER PRIMARY KEY AUTOINCREMENT, room TEXT NOT NULL REFERENCES worlds(room),
     seats INTEGER NOT NULL, at INTEGER NOT NULL, state TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS snapshots_by_world ON snapshots(room,id);
   `);
  }
  private write<T>(operation: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = operation();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      if (this.db.isTransaction) this.db.exec("ROLLBACK");
      throw error;
    }
  }
  close() {
    this.db.close();
  }
  count() {
    return Number(this.db.prepare("SELECT COUNT(*) AS n FROM worlds").get()!.n);
  }
  private record(room: string) {
    if (typeof room !== "string" || !/^[a-f0-9]{16}$/.test(room))
      throw hiddenRoom();
    const row = this.db
      .prepare(
        "SELECT seats,day,pvp,invite IS NOT NULL AS active FROM worlds WHERE room=?",
      )
      .get(room);
    if (!row) throw hiddenRoom();
    return row;
  }
  private addMember(room: string, id: number, name: string): Grant {
    const token = credential(),
      recovery = credential(24);
    this.db
      .prepare(
        "INSERT INTO members(room,id,name,token,recovery) VALUES(?,?,?,?,?)",
      )
      .run(room, id, displayName(name), digest(token), digest(recovery));
    return { room, id, token, recovery };
  }
  create(state: World, name: string): Grant {
    checkRoster(state, 2);
    const room = randomBytes(8).toString("hex");
    return this.write(() => {
      this.db
        .prepare(
          "INSERT INTO worlds(room,state,seats,pvp,day) VALUES(?,?,2,?,?)",
        )
        .run(room, serialize(state), Number(!!state.pvp), timeAt(state.t).day);
      const grant = this.addMember(room, 0, name);
      this.snapshot(room);
      return grant;
    });
  }
  load(room: string): World {
    const { seats } = this.record(room);
    const data = this.db
      .prepare("SELECT state FROM worlds WHERE room=?")
      .get(room)!;
    const state = deserialize(String(data.state));
    checkRoster(state, Number(seats));
    return state;
  }
  private persist(room: string, state: World) {
    this.db
      .prepare("UPDATE worlds SET state=?,seats=?,pvp=?,day=? WHERE room=?")
      .run(
        serialize(state),
        state.players.length,
        Number(!!state.pvp),
        timeAt(state.t).day,
        room,
      );
  }
  save(room: string, state: World): void {
    this.write(() => {
      checkRoster(state, Number(this.record(room).seats));
      this.persist(room, state);
      const latest = this.db
        .prepare(
          "SELECT at FROM snapshots WHERE room=? ORDER BY id DESC LIMIT 1",
        )
        .get(room);
      if (!latest || Date.now() - Number(latest.at) >= backupDelay)
        this.snapshot(room);
    });
  }
  authenticate(room: string, token: string): number {
    if (typeof room !== "string") throw hiddenRoom();
    const row = this.db
      .prepare("SELECT id FROM members WHERE room=? AND token=?")
      .get(room, digest(token));
    if (!row)
      throw new StoreError(
        "Access denied. Use your recovery code to reconnect.",
      );
    return Number(row.id);
  }
  info(room: string): RoomInfo {
    const row = this.record(room);
    const members = this.db
      .prepare(
        "SELECT id,name FROM members WHERE room=? AND token IS NOT NULL ORDER BY id",
      )
      .all(room)
      .map((m) => ({ id: Number(m.id), name: String(m.name) }));
    return {
      room,
      name: members[0].name + "’s world",
      members,
      pvp: !!row.pvp,
      day: Number(row.day),
      inviteActive: !!row.active,
    };
  }
  invite(room: string): string {
    const code = credential();
    this.write(() => {
      if (Number(this.record(room).seats) >= 4)
        throw new StoreError("All three towns are reserved.");
      this.db
        .prepare("UPDATE worlds SET invite=? WHERE room=?")
        .run(digest(code), room);
    });
    return code;
  }
  revoke(room: string): void {
    this.record(room);
    this.db.prepare("UPDATE worlds SET invite=NULL WHERE room=?").run(room);
  }
  private invitedRoom(code: string) {
    const row = this.db
      .prepare("SELECT room FROM worlds WHERE invite=?")
      .get(digest(code));
    if (!row) throw new StoreError("Invite expired or already used.");
    return String(row.room);
  }
  preview(code: string): RoomInfo {
    return this.info(this.invitedRoom(code));
  }
  join(code: string, name: string): Grant {
    return this.write(() => {
      const room = this.invitedRoom(code);
      const state = this.load(room),
        id = state.players.length;
      if (id > 3) throw new StoreError("All three towns are reserved.");
      const grant = this.addMember(room, id, name);
      joinTown(state, id);
      checkRoster(state, id + 1);
      this.revoke(room);
      this.persist(room, state);
      this.snapshot(room);
      return grant;
    });
  }
  recover(room: string, recovery: string): Grant {
    this.record(room);
    const token = credential(),
      next = credential(24);
    const row = this.db
      .prepare(
        "UPDATE members SET token=?, recovery=? WHERE room=? AND recovery=? RETURNING id",
      )
      .get(digest(token), digest(next), room, digest(recovery));
    if (!row) throw new StoreError("Recovery code invalid or already used.");
    return { room, id: Number(row.id), token, recovery: next };
  }
  remove(room: string, id: number): void {
    this.record(room);
    if (id !== 2 && id !== 3) throw new StoreError("Choose a guest to remove.");
    const result = this.db
      .prepare(
        "UPDATE members SET token=NULL,recovery=NULL WHERE room=? AND id=? AND token IS NOT NULL",
      )
      .run(room, id);
    if (!result.changes) throw new StoreError("Guest not found.");
  }
  private snapshot(room: string) {
    this.db
      .prepare(
        "INSERT INTO snapshots(room,seats,at,state) SELECT room,seats,?,state FROM worlds WHERE room=?",
      )
      .run(Date.now(), room);
    this.db
      .prepare(
        "DELETE FROM snapshots WHERE room=? AND id NOT IN (SELECT id FROM snapshots WHERE room=? ORDER BY id DESC LIMIT ?)",
      )
      .run(room, room, backupLimit);
  }
  backups(room: string): { id: number; at: number }[] {
    const { seats } = this.record(room);
    return this.db
      .prepare(
        "SELECT id,at FROM snapshots WHERE room=? AND seats=? ORDER BY id DESC",
      )
      .all(room, seats)
      .map((row) => ({ id: Number(row.id), at: Number(row.at) }));
  }
  restore(room: string, id: number): World {
    return this.write(() => {
      const { seats } = this.record(room);
      if (!Number.isSafeInteger(id) || id <= 0)
        throw new StoreError("Invalid backup.");
      const row = this.db
        .prepare(
          "SELECT state FROM snapshots WHERE room=? AND seats=? AND id=?",
        )
        .get(room, seats, id);
      if (!row)
        throw new StoreError(
          "This backup is unavailable for the current players.",
        );
      const state = deserialize(String(row.state));
      checkRoster(state, Number(seats));
      this.snapshot(room);
      this.persist(room, state);
      return state;
    });
  }
}
