// Two clients in a new disposable room. No browser saves or existing rooms.
import assert from "node:assert/strict";
import { applyNodeChanges } from "./node-updates.ts";
import { createRoom, joinRoom, roomSocket } from "./room-preview-helper.mjs";
const sockets = [];
async function join(grant) {
  const socket = roomSocket(grant);
  sockets.push(socket);
  let id = -1,
    nodes;
  function until(condition) {
    return new Promise((resolve, reject) => {
      const limit = setTimeout(() => {
        socket.off("message", receive);
        reject(Error("Room timeout " + condition));
      }, 10000);
      function receive(raw) {
        const { id: me, state, changes } = JSON.parse(String(raw));
        if (!state) return;
        if (me !== undefined) id = me;
        if (state.nodes) nodes = state.nodes;
        if (changes) applyNodeChanges(nodes, changes);
        state.nodes = nodes;
        if (!condition(state, state.players[id])) return;
        clearTimeout(limit);
        socket.off("message", receive);
        resolve(state);
      }
      socket.on("message", receive);
    });
  }
  await until(() => true);
  assert.equal(id, grant.id);
  const send = (op, fields = {}) =>
    socket.send(JSON.stringify({ op, ...fields }));
  send("look", { key: "0000032" });
  send("go", { key: "Outskirts", x: 465, y: 166 });
  await until((_, p) => p.zone === "Outskirts");
  return { until, send, id };
}
try {
  const owner = await createRoom("Scout"),
    guest = await joinRoom(owner, "Porter");
  const a = await join(owner),
    b = await join(guest);
  const open = (client) =>
    client.send("go", { key: "cache-trail", x: -250, y: 135 });
  const key = "cache-trail";
  const trail = (s) => s.chests.find((c) => c.key === key);
  const has = (p, uid) => p.bag.some((s) => s?.gear?.uid === uid);
  open(a);
  const host = await a.until((s, p) => trail(s).open && p.openChest === key);
  const item = trail(host).slots.find((s) => s?.gear);
  const uid = item.gear.uid;
  const i = trail(host).slots.indexOf(item);
  assert.equal(host.players[a.id].skills.looting, 10);
  const peer = await b.until((s, p) => trail(s).open && !p.openChest);
  assert.deepEqual(trail(peer), trail(host));
  b.send("takeLoot", { key, i });
  open(b);
  const ready = await b.until((s, p) => p.openChest === key);
  assert.equal(ready.players[b.id].skills.looting, 0);
  assert.equal(trail(ready).slots[i].gear.uid, uid);
  a.send("takeLoot", { key, i });
  b.send("takeLoot", { key, i });
  // Each socket sees only its own pack. Compare both owners' snapshots,
  // and check that a peer never receives the private gear stack.
  const players = [a, b];
  async function packsWhen(check) {
    const frames = await Promise.all(
      players.map((client) => client.until((s) => check(trail(s)))),
    );
    return frames.map((state, index) => {
      assert.deepEqual(state.players[players[1 - index].id].bag, []);
      return state.players[players[index].id];
    });
  }
  const result = await packsWhen((chest) => !chest.slots[i]);
  assert.equal(result.filter((p) => has(p, uid)).length, 1);
  const index = result.findIndex((p) => has(p, uid));
  const winner = players[index],
    otherClient = players[1 - index];
  const from = result[index].bag.findIndex((s) => s?.gear?.uid === uid);
  winner.send("putLoot", { key, i: from, x: 9 });
  const deposited = await packsWhen(
    (chest) => chest.slots[9]?.gear?.uid === uid,
  );
  assert.ok(deposited.every((p) => !has(p, uid)));
  otherClient.send("takeLoot", { key, i: 9 });
  const finish = await packsWhen((chest) => !chest.slots[9]);
  assert.ok(has(finish[1 - index], uid));
  assert.ok(!has(finish[index], uid));
  a.send("closeLoot", { key });
  b.send("closeLoot", { key });
  const fern = host.nodes.findIndex(
    (n) => n.zone === "Outskirts" && n.kind === "fern",
  );
  const { x, y } = host.nodes[fern];
  a.send("go", { key: "fern", x, y });
  const picked = await a.until((s, p) => p.fern > 0 && s.nodes[fern].ready > 0);
  const other = await b.until((s) => s.t >= picked.t);
  assert.equal(other.nodes[fern].ready, picked.nodes[fern].ready);
  assert.ok(other.nodes[fern].ready - other.t > 2300);
  assert.equal(other.players[b.id].fern, 0);
  console.log("Both players see the same fern deadline.");
  console.log(
    "Shared chest state, simultaneous withdrawals, deposit and cross-player handoff passed in a two-player room.",
  );
} finally {
  for (const s of sockets) s.close();
}
