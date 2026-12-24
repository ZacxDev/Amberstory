// Use a disposable local SQLite database. No existing room or player is used.
import { joinRoom, roomSocket } from "./room-preview-helper.mjs";
import { preset } from "./playtest.ts";
import { pathId } from "./paths.ts";
import assert from "node:assert/strict";
const port = Number(process.env.PORT);
assert.ok(port && port !== 5174);
const origin = "http://127.0.0.1:" + port;
const state = preset("roads").world;
const reply = await fetch(origin + "/api/worlds/create", {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json" },
  body: JSON.stringify({ state, name: "Paver" }),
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
      () => reject(Error("Waiting for road update")),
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
const cell = pathId(0, -48);
try {
  const a = enter(owner);
  await until(a, (p) => !p.paths[cell]);
  const b = enter(guest);
  await until(b, (p) => !p.paths[cell]);
  const both = Promise.all(
    [a, b].map((s) => until(s, (p) => p.paths[cell] === "cobble")),
  );
  a.send(JSON.stringify({ op: "path", key: "cobble", cells: [cell] }));
  const [hostView, guestView] = await both;
  assert.equal(hostView.stone + hostView.storage.stone, 98);
  assert.equal(guestView.pathUndo, undefined);
  a.close();
  b.close();
  await new Promise((r) => setTimeout(r, 500));
  const reconnected = enter(owner);
  await until(reconnected, (p) => p.paths[cell] === "cobble");
  reconnected.send(JSON.stringify({ op: "path", key: "undo", cells: [] }));
  const after = await until(reconnected, (p) => !p.paths[cell]);
  assert.equal(after.stone + after.storage.stone, 100);
  console.log(
    "Multiplayer paving, guest visibility, reconnect, undo and full refund passed.",
  );
} finally {
  for (const socket of members) socket.close();
}
