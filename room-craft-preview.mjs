import { applyNodeChanges } from "./node-updates.ts";
// Use a disposable room, independent of browser storage and other towns.
import { createRoom, roomSocket } from "./room-preview-helper.mjs";
import { defaultLook, encodeLook } from "./appearance.ts";
import assert from "node:assert/strict";
const owner = await createRoom("Carpenter");
let socket;
let frame;
let id;
const connect = async () => {
  socket = roomSocket(owner);
  frame = undefined;
  socket.on("message", (data) => {
    const next = JSON.parse(data.toString());
    if (!next.state) return;
    if (next.changes) {
      applyNodeChanges(frame.state.nodes, next.changes);
      next.state.nodes = frame.state.nodes;
    }
    frame = next;
    if (frame.id !== undefined) {
      assert.equal(frame.id, owner.id);
      id = frame.id;
    }
  });
  await until(() => frame?.state.nodes);
  assert.equal(id, owner.id);
};
async function until(check) {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > 10000)
      throw Error(
        "Timed out: " + check + " " + frame?.state.players[id].notice,
      );
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}
const player = () => frame.state.players[id];
const command = (op, params = {}) =>
  socket.send(JSON.stringify({ op, ...params }));
try {
  await connect();
  command("look", { key: encodeLook(defaultLook()) });
  await until(() => player().customized);
  for (const [key, item] of [
    ["branch", "wood"],
    ["pebble", "stone"],
    ["grass", "fiber"],
    ["grass","fiber"],
  ]) {
    const p = player();
    const distance = (n) => Math.hypot(n.x - p.x, n.y - p.y);
    const n = frame.state.nodes
      .filter((n) => n.kind === key && n.zone === p.zone && !n.ready)
      .sort((a, b) => distance(a) - distance(b))[0];
    const before=p[item];
    command("go", { key, x: n.x, y: n.y });
    await until(() => player()[item] > before);
  }
  for(const key of ["hammerHead","plantCord"]){ command("makeComponent",{key}); await until(()=>player()[key]===1); }
  command("craftTool", { key: "hammer" });
  await until(() => player().craft);
  await until(
    () =>
      frame.activity === "Crafting" &&
      player().craft.elapsed >= 6,
  );
  const before = player().craft.elapsed;
  await new Promise((resolve) => {
    socket.once("close", resolve);
    socket.close();
  });
  await connect();
  const elapsed = player().craft.elapsed;
  assert.ok(elapsed >= before);
  await until(() => frame.state.t > player().craft.resumeAt + elapsed + 7);
  assert.equal(player().craft.elapsed, elapsed);
  command("holdComponent", { key: "hammer" });
  await until(() => player().crafted.hammer);
  console.log(
    "Room crafting, effort sync, disconnect pause, reconnect and completion passed",
  );
} finally {
  socket?.close();
}
