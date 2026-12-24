// Use a disposable local SQLite database. No existing room or player is used.
import { joinRoom, roomSocket } from "./room-preview-helper.mjs";
import { preset } from "./playtest.ts";
import { stationSite } from "./stations.ts";
import assert from "node:assert/strict";
const port = Number(process.env.PORT);
assert.ok(port && port !== 5174);
const origin = "http://127.0.0.1:" + port;
const state = preset("gear").world;
const reply = await fetch(origin + "/api/worlds/create", {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json" },
  body: JSON.stringify({ state, name: "Carpenter" }),
});
assert.equal(reply.status, 200);
const owner = await reply.json();
const guest = await joinRoom(owner);
const members = [];
function enter(grant) {
  const socket = roomSocket(grant);
  members.push(socket);
  return socket;
}
function until(socket, test) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Error("Waiting for work slot update")),
      12000,
    );
    function watch(raw) {
      const { state } = JSON.parse(raw.toString());
      if (!state || !test(state.players[0])) return;
      clearTimeout(timer);
      socket.off("message", watch);
      resolve(state.players[0]);
    }
    socket.on("message", watch);
  });
}
const host = state.players[0];
const key = host.bag[0].gear.uid,
  x = stationSite(host).uid;
const bench = (p) => p.buildings.find((s) => s.uid === x);
try {
  const a = enter(owner);
  await until(a, (p) => p.bag[0]?.gear?.uid === key);
  const b = enter(guest);
  await until(b, () => true);
  a.send(JSON.stringify({ op: "putWork", key, i: 0, x }));
  const staged = await until(a, (p) => bench(p).workItem?.gear?.uid === key);
  assert.equal(staged.bag[0], null);
  const other = await until(b, () => true);
  assert.ok(!bench(other).workItem && !bench(other).workOrigin);
  assert.equal(other.bag.length, 0);
  a.close();
  b.close();
  await new Promise((r) => setTimeout(r, 500));
  const next = enter(owner);
  await until(next, (p) => bench(p).workItem?.gear?.uid === key);
  next.send(JSON.stringify({ op: "repairGear", i: -2, key }));
  await until(next, (p) => bench(p).workItem?.tool?.hp === 80);
  next.send(JSON.stringify({ op: "takeWork", i: -2, key, x }));
  const returned = await until(next, (p) => !bench(p).workItem);
  assert.equal(returned.bag.filter((s) => s?.gear?.uid === key).length, 1);
  console.log("Work slot privacy, reconnect, repair, and retrieval passed.");
} finally {
  for (const socket of members) socket.close();
}
