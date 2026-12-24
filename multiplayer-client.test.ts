import test from "node:test";
import assert from "node:assert/strict";
import {
  cleanName,
  playerName,
  inviteURL,
  roomURL,
  trustedLocal,
  memberships,
  membership,
  remember,
  auth,
} from "./multiplayer-client.ts";

test("Grant storage is per-world and leaves campaigns, checkpoints and unrelated keys intact", () => {
  const initial = {
    "maple.world.7": "campaign",
    "maple.playtest.2": "test",
    "maple.playtest.1.named.old": "old",
    "maple.membership.1.123456789abcdef0": "invalid",
  };
  const storage = Object.assign(
    { ...initial },
    {
      getItem(k: string) {
        return (this as unknown as Record<string, string>)[k] ?? null;
      },
      setItem(k: string, v: string) {
        (this as unknown as Record<string, string>)[k] = v;
      },
    },
  ) as unknown as Storage;
  const grant = {
    room: "1111222233334444",
    id: 0,
    token: "private",
    recovery: "backup",
  };
  remember(storage, grant, "Rowan");
  remember(storage, { ...grant, room: "1234567812345678", id: 2 }, "Reed");
  assert.equal(memberships(storage).length, 2);
  assert.equal(membership(storage, "1111222233334444")?.name, "Rowan");
  assert.equal(membership(storage, "123456789abcdef0"), undefined);
  assert.deepEqual(auth(grant), { room: grant.room, token: "private" });
  for (const [k, v] of Object.entries(initial))
    assert.equal(storage.getItem(k), v);
});
test("Only the single-use code is present in an invite, and only in its hash", () => {
  const url = new URL(inviteURL("a_b-c", "https://example.test"));
  assert.equal(url.search, "");
  assert.equal(url.pathname, "/");
  assert.equal(url.hash, "#join=a_b-c");
  assert.equal(roomURL("1111222233334444"), "/?room=1111222233334444");
  assert.equal(trustedLocal("http://127.0.0.1:5174"), true);
  assert.equal(trustedLocal("http://localhost:5174"), true);
  assert.equal(trustedLocal("http://localhost:5173"), false);
  assert.equal(trustedLocal("http://127.0.0.1:5174.example.test"), false);
});
test("Nicknames support non-English names and reject markup or control characters", () => {
  assert.equal(cleanName("  A\u0301  B  "), "Á B");
  for (const s of [
    "Mira",
    "Олена",
    "O’Brien",
    "T. Lake",
    "夏",
    "José",
    "Fer_n",
  ])
    assert.ok(playerName.test(s));
  for (const s of ["", "<tag>", "a&b", "a\nb", "Z".repeat(25)])
    assert.equal(playerName.test(s), false);
});
