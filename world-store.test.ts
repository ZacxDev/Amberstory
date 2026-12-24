import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  rmSync,
  readFileSync,
  readdirSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dayTicks } from "./clock.ts";
import { world } from "./world.ts";
import { preset } from "./playtest.ts";
import { restoreRoute, routeSnapshot } from "./resident-routing.ts";
import { WorldStore, StoreError } from "./world-store.ts";

test("SQLite restart restores an independent town, inventories, route, credentials and active invitation", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "maple-world-store-"));
  const path = join(dir, "world.sqlite");
  let store = new WorldStore(path);
  t.after(() => {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const game = preset("splitting").world;
  const owner = store.create(game, "  Zoë  ");
  assert.equal(owner.id, 0);
  const invite = store.invite(owner.room);
  game.t = dayTicks + 7;
  game.pvp = true;
  const p = game.players[0];
  p.gold = 94;
  p.wood = 12;
  game.mobs[0].networkId = 911;
  const route = { x: 80, y: 50, path: [{ x: 120, y: 110 }] };
  restoreRoute(p.residents[0], route);
  store.save(owner.room, game);
  assert.equal(game.mobs[0].networkId, 911);
  store.close();
  store = new WorldStore(path);
  const loaded = store.load(owner.room);
  const info = store.info(owner.room);
  assert.equal(store.count(), 1);
  assert.equal(loaded.t, game.t);
  assert.equal(loaded.players[0].gold, 94);
  assert.equal(loaded.mobs[0].networkId, undefined);
  assert.deepEqual(loaded.players[0].bag, p.bag);
  assert.deepEqual(routeSnapshot(loaded.players[0].residents[0]), route);
  loaded.players[0].wood--;
  assert.equal(loaded.players[0].bag.find((x) => x?.id === "wood")?.amount, 11);
  assert.equal(store.load(owner.room).players[0].wood, 12);
  assert.equal(store.authenticate(owner.room, owner.token), 0);
  assert.deepEqual(info, {
    room: owner.room,
    name: "Zoë’s world",
    members: [{ id: 0, name: "Zoë" }],
    pvp: true,
    day: 2,
    inviteActive: true,
  });
  assert.deepEqual(store.preview(invite), info);
  assert.equal(statSync(path).mode & 0o077, 0);
  for (const file of readdirSync(dir)) {
    const bytes = readFileSync(join(dir, file));
    for (const secret of [owner.token, owner.recovery, invite])
      assert.ok(!bytes.includes(secret));
  }
  assert.equal(store.recover(owner.room, owner.recovery).id, 0);
});

test("preview is read-only, invites rotate and failed joins do not consume a seat or code", (t) => {
  const store = new WorldStore(":memory:");
  t.after(() => store.close());
  for (const bad of [
    "",
    "  ",
    "<b>bot</b>",
    'ab" onclick=',
    "guest\u0000hidden",
    "G".repeat(25),
  ])
    assert.throws(() => store.create(world(41, true), bad), StoreError);
  assert.equal(store.count(), 0);
  const { room } = store.create(world(41, true), "Maple");
  const first = store.invite(room),
    second = store.invite(room);
  assert.throws(() => store.preview(first), StoreError);
  store.revoke(room);
  assert.equal(store.info(room).inviteActive, false);
  assert.throws(() => store.join(second, "Fern"), StoreError);
  const accepted = store.invite(room);
  for (let i = 0; i < 3; i++)
    assert.equal(store.preview(accepted).members.length, 1);
  assert.throws(() => store.join(accepted, "<script>"), StoreError);
  assert.equal(store.load(room).players.length, 2);
  const guest = store.join(accepted, "Alice");
  assert.equal(guest.id, 2);
  assert.equal(store.authenticate(room, guest.token), 2);
  assert.throws(() => store.join(accepted, "Other"), StoreError);
  assert.throws(() => store.preview(accepted), StoreError);
  assert.equal(store.info(room).inviteActive, false);
  assert.deepEqual(
    store.load(room).players.map((p) => [p.id, p.bot]),
    [
      [0, false],
      [1, true],
      [2, false],
    ],
  );
});

test("recovery rotates both secrets and removal keeps the previous player's town reserved", (t) => {
  const store = new WorldStore(":memory:");
  t.after(() => store.close());
  const host = store.create(world(1, true), "Host");
  const other = store.create(world(1, true), "Host");
  const { room } = host;
  const guest = store.join(store.invite(room), "Guest");
  const w = store.load(room);
  w.players[2].gold = 775;
  store.save(room, w);
  assert.throws(() => store.authenticate(other.room, guest.token), StoreError);
  assert.throws(() => store.recover(other.room, guest.recovery), StoreError);
  assert.throws(() => store.authenticate(room, guest.recovery), StoreError);
  assert.throws(() => store.recover(room, guest.token), StoreError);
  const next = store.recover(room, guest.recovery);
  assert.equal(store.authenticate(room, next.token), 2);
  assert.throws(() => store.authenticate(room, guest.token), StoreError);
  assert.throws(() => store.recover(room, guest.recovery), StoreError);
  const backup = store.backups(room)[0];
  for (const id of [0, 1, 3, 7])
    assert.throws(() => store.remove(room, id), StoreError);
  store.remove(room, 2);
  assert.throws(() => store.authenticate(room, next.token), StoreError);
  assert.throws(() => store.recover(room, next.recovery), StoreError);
  assert.equal(store.load(room).players[2].gold, 775);
  const third = store.join(store.invite(room), "Third");
  assert.equal(third.id, 3);
  assert.equal(store.load(room).players[2].gold, 775);
  assert.deepEqual(
    store.info(room).members.map((m) => m.id),
    [0, 3],
  );
  assert.throws(() => store.invite(room), StoreError);
  assert.throws(() => store.restore(room, backup.id), StoreError);
  assert.throws(() => store.save(room, w), StoreError);
  assert.equal(store.load(room).players.length, 4);
  assert.equal(store.authenticate(room, host.token), 0);
});

test("backups rotate per world, reject mismatched rosters and keep an undo point without restoring old access", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1700000000000 });
  const store = new WorldStore(":memory:");
  t.after(() => store.close());
  const state = world(58, true);
  const owner = store.create(state, "Player");
  const other = store.create(world(85, true), "Other");
  const room = owner.room;
  const initial = store.backups(room)[0];
  const guest = store.join(store.invite(room), "Guest");
  assert.throws(() => store.restore(room, initial.id), StoreError);
  const current = store.load(room);
  store.save(room, current);
  assert.equal(store.backups(room).length, 1);
  const earliest = store.backups(room)[0];
  for (let i = 1; i <= 8; i++) {
    current.t = dayTicks * i;
    current.players[0].gold = i;
    t.mock.timers.tick(300000);
    store.save(room, current);
  }
  const backups = store.backups(room);
  assert.equal(backups.length, 6);
  assert.equal(backups[0].at, Date.now());
  assert.throws(() => store.restore(room, earliest.id), StoreError);
  assert.throws(() => store.restore(other.room, backups[2].id), StoreError);
  const rotated = store.recover(room, owner.recovery);
  store.remove(room, guest.id);
  const restored = store.restore(room, backups[2].id);
  assert.equal(restored.t, dayTicks * 6);
  assert.equal(store.info(room).day, 7);
  assert.equal(store.load(room).players[0].gold, 6);
  assert.equal(store.authenticate(room, rotated.token), 0);
  assert.throws(() => store.authenticate(room, owner.token), StoreError);
  assert.throws(() => store.authenticate(room, guest.token), StoreError);
  assert.throws(() => store.recover(room, guest.recovery), StoreError);
  assert.equal(
    store.restore(room, store.backups(room)[0].id).players[0].gold,
    8,
  );
  assert.equal(store.backups(other.room).length, 1);
});

test("late joins cannot be lost to stale saves or a second database connection", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "maple-members-"));
  const path = join(dir, "world.sqlite");
  const a = new WorldStore(path),
    b = new WorldStore(path);
  t.after(() => {
    a.close();
    b.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const state = world(11, true);
  const { room } = a.create(state, "Host");
  assert.equal(b.load(room).pvp, false);
  assert.equal(state.pvp, undefined);
  const stale = b.load(room);
  const invite = a.invite(room);
  assert.equal(b.preview(invite).room, room);
  const member = b.join(invite, "Guest");
  assert.throws(() => a.join(invite, "Duplicate"), StoreError);
  assert.throws(() => a.save(room, stale), StoreError);
  assert.equal(a.load(room).players.length, 3);
  assert.equal(a.authenticate(room, member.token), 2);
  a.remove(room, 2);
  assert.throws(() => b.authenticate(room, member.token), StoreError);
});
