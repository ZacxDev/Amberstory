import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { once } from "node:events";
import { WebSocket } from "ws";
import { worldService } from "./world-service.ts";
import { preset } from "./playtest.ts";

test("only members can connect and only the host can manage a copied world", async (t) => {
  const service = worldService(":memory:");
  const server = createServer((req, res) => {
    void service.api(req, res);
  });
  service.attach(server);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    service.shutdown();
    server.close();
  });
  const origin = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
  const request = async (action: string, body: object, caller = origin) => {
    const response = await fetch(origin + "/api/worlds/" + action, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: caller },
      body: JSON.stringify(body),
    });
    return { status: response.status, value: (await response.json()) as any };
  };
  const original = preset("artisans").world;
  original.seed = undefined;
  const hostKey = process.env.MAPLE_HOST_KEY;
  const host = { name: "Cedar", state: original, hostKey };
  assert.equal(
    (await request("create", host, "https://example.invalid")).status,
    403,
  );
  assert.equal(
    (await request("create", { ...host, state: { players: [] } })).status,
    400,
  );
  const { value: owner, status } = await request("create", host);
  assert.equal(status, 200);
  const { room } = owner;
  const connect = (token: string) => {
    const socket = new WebSocket(
      origin.replace(/^http/, "ws") + "/play?room=" + room,
      { origin },
    );
    socket.once("open", () =>
      socket.send(JSON.stringify({ token, patches: true })),
    );
    return socket;
  };
  const denied = connect("invalid");
  assert.equal((await once(denied, "close"))[0], 1008);
  const socket = connect(owner.token);
  const first = JSON.parse(String((await once(socket, "message"))[0]));
  assert.equal(first.id, 0);
  assert.equal(
    first.state.players[0].buildings.length,
    original.players[0].buildings.length,
  );
  const { code } = (await request("invite", owner)).value;
  const preview = await request("preview", { code });
  assert.equal(preview.value.room, room);
  assert.ok(!("state" in preview.value));
  const attempts = await Promise.all(
    ["Bee", "Jay"].map((name) => request("join", { name, code })),
  );
  assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 400]);
  const guest = attempts.find((r) => r.status === 200)!.value;
  assert.equal(guest.id, 2);
  for (const action of [
    "invite",
    "revoke",
    "remove",
    "restore",
    "backups",
    "pvp",
  ])
    assert.equal((await request(action, guest)).status, 403, action);
  const other = (
    await request("join", {
      code: (await request("invite", owner)).value.code,
      name: "Ash",
    })
  ).value;
  assert.equal(other.id, 3);
  assert.equal((await request("invite", owner)).status, 400);
  socket.close();
  await once(socket, "close");
  const reconnect = connect(guest.token);
  const frame = JSON.parse(String((await once(reconnect, "message"))[0]));
  assert.equal(frame.id, 2);
  assert.ok(frame.state.players[0].offline);
  assert.equal(frame.state.players.length, 4);
  assert.equal(frame.state.pvp, false);
  const kicked = once(reconnect, "close");
  assert.equal((await request("remove", { ...owner, id: 2 })).status, 200);
  assert.equal((await kicked)[0], 1008);
  assert.equal((await request("info", guest)).status, 400);
  assert.equal(
    (await request("recover", { room, recovery: guest.recovery })).status,
    400,
  );
});
