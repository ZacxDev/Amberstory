// Use only with a local test server pointing at a temporary database.
// The private tokens and recovery codes stay in this process.
import { WebSocket } from "ws";
import assert from "node:assert/strict";

const port = Number(process.env.PORT || 5174);
assert.ok(Number.isInteger(port) && port > 0 && port < 65536);
const origin = "http://127.0.0.1:" + port;

// Docker port forwarding presents a bridge IP to the container. In the
// isolated container test we use service clients without a browser Origin.
const headers =
  process.env.MAPLE_TEST_SERVICE === "1" ? {} : { Origin: origin };
async function post(action, body) {
  const response = await fetch(origin + "/api/worlds/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok)
    throw Error(action + " failed with HTTP " + response.status);
  return response.json();
}
export async function createRoom(name = "Host") {
  const grant = await post("create", {
    name,
    hostKey: process.env.MAPLE_HOST_KEY,
  });
  assert.equal(grant.id, 0);
  return grant;
}
export async function joinRoom({ room, token }, name = "Guest") {
  const { code } = await post("invite", { room, token });
  const guest = await post("join", { code, name });
  assert.equal(guest.room, room);
  assert.ok(guest.id === 2 || guest.id === 3);
  return guest;
}
export function roomSocket({ room, token }) {
  const socket = new WebSocket(
    "ws://127.0.0.1:" + port + "/play?room=" + encodeURIComponent(room),
    { headers },
  );
  socket.once("open", () => socket.send(JSON.stringify({ token })));
  return socket;
}
