import { copyCampaign } from "./world-service.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { dayTicks, daylightTicks } from "./clock.ts";
import { quotePrice, stallFor, stallTerms, travelerAt } from "./commerce.ts";
import {
  agreed,
  diplomacyCommand,
  openCase,
  projectDiplomacy,
  raidBlock,
  restoreDiplomacy,
  standing,
  tickDiplomacy,
} from "./diplomacy.ts";
import { capacity } from "./inventory.ts";
import { supplierPrice } from "./market.ts";
import { forHosting, joinTown } from "./multiplayer.ts";
import { decodeRun, encodeRun, preset } from "./playtest.ts";
import { schedule } from "./raids.ts";
import { ensureResidents } from "./residents.ts";
import { socialEvent, tell } from "./social.ts";
import {
  actorId,
  founderKey,
  merchantId,
  residentId,
} from "./social-identity.ts";
import { tick, addSoloNeighbor, command, world } from "./world.ts";

function fixture() {
  const w = world(5174, true),
    p = w.players[0];
  p.customized = true;
  p.gold = 100;
  addSoloNeighbor(w, true);
  return { w, p, b: w.players[1], other: w.players[2] };
}
test("trust and trade reliance reflect completed exchanges, and timber terms consume real supplies", () => {
  const { w, p, b, other } = fixture();
  const offer = { op: "accord", key: "trade", i: b.id };
  diplomacyCommand(w, p, offer);
  assert.ok(!agreed(w, p.id, b.id, "trade"));
  command(w, p, { op: "gift", i: b.id });
  assert.equal(standing(w, b.id, p.id).trust, 10);
  assert.equal(standing(w, b.id, p.id).reliance, 0);
  assert.equal(standing(w, other.id, p.id).trust, 0);
  diplomacyCommand(w, p, offer);
  assert.ok(agreed(w, p.id, b.id, "trade"));
  const trade = { op: "trade", i: b.id };
  const stock = b.storage.wood;
  p.bag = Array.from({ length: capacity(p) }, () => ({
    id: "stone",
    amount: 20,
  }));
  command(w, p, trade);
  assert.equal(b.storage.wood, stock);
  p.bag = [];
  command(w, p, trade);
  assert.equal(p.wood, 11);
  assert.equal(p.gold, 80);
  assert.equal(b.storage.wood, stock - 11);
  assert.equal(standing(w, p.id, b.id).reliance, 6);
  diplomacyCommand(w, p, { ...offer, op: "endAccord" });
  command(w, p, trade);
  assert.equal(p.wood, 21);
  assert.equal(p.relations[b.id], 30);
  assert.equal(p.relations[other.id], 0);
});
test("signing mutual defense prevents raids until ended and pays only available arrows", () => {
  const { w, p, b, other } = fixture();
  const offer = { op: "accord", key: "defense", i: b.id };
  for (let i = 0; i < 2; i++) command(w, p, { op: "gift", i: b.id });
  diplomacyCommand(w, p, offer);
  assert.ok(raidBlock(w, p, b));
  assert.equal(raidBlock(w, p, other), "");
  p.storage.arrow = 5;
  const n = b.storage.arrow;
  assert.equal(schedule(w, b), true);
  assert.equal(b.storage.arrow, n + 5);
  assert.equal(p.storage.arrow, 0);
  assert.equal(schedule(w, b), false);
  assert.equal(b.storage.arrow, n + 5);
  diplomacyCommand(w, p, { ...offer, op: "endAccord" });
  assert.equal(raidBlock(w, p, b), "");
});
test("human arrangements require both settlements and are removed before a new guest takes a seat", () => {
  const { w, p, other } = fixture();
  const offer = { op: "accord", i: other.id, key: "works" };
  command(w, p, { op: "gift", i: other.id });
  diplomacyCommand(w, p, offer);
  assert.ok(agreed(w, p.id, other.id, "works"));
  const hosted = forHosting(w);
  assert.equal(hosted.diplomacy.treaties.length, 0);
  assert.equal(hosted.diplomacy.standings.length, 0);
  const guest = joinTown(hosted, 2);
  const host = hosted.players[0];
  diplomacyCommand(hosted, host, offer);
  diplomacyCommand(hosted, host, offer);
  assert.ok(!agreed(hosted, host.id, guest.id, "works"));
  diplomacyCommand(hosted, guest, { ...offer, i: 0 });
  assert.ok(agreed(hosted, host.id, guest.id, "works"));
  diplomacyCommand(hosted, guest, { op: "endAccord", key: "works", i: 0 });
  assert.ok(!agreed(hosted, host.id, guest.id, "works"));
  diplomacyCommand(hosted, host, offer);
  hosted.t += 901;
  diplomacyCommand(hosted, guest, { ...offer, i: 0 });
  assert.ok(!agreed(hosted, host.id, guest.id, "works"));
});
test("a private incident only becomes a grievance on credible evidence; acknowledgement and compensation are single use", () => {
  const { w, p, b, other } = fixture();
  ensureResidents(b);
  const victim = residentId(b, b.residents[0]);
  const founder = founderKey(b);
  const id = socialEvent(w, "harm", actorId(p), victim, undefined, []);
  tickDiplomacy(w);
  assert.equal(openCase(w, p, b), undefined);
  assert.ok(tell(w, id, victim, founder));
  tickDiplomacy(w);
  tickDiplomacy(w);
  assert.equal(standing(w, b.id, p.id).grievances, 10);
  assert.equal(projectDiplomacy(w, other.id).cases.length, 0);
  assert.ok(!JSON.stringify(projectDiplomacy(w, p.id)).includes(victim));
  const accept = { op: "responsibility", i: b.id };
  diplomacyCommand(w, p, accept);
  const trust = standing(w, b.id, p.id).trust;
  diplomacyCommand(w, p, accept);
  assert.equal(standing(w, b.id, p.id).trust, trust);
  const gold = b.gold;
  const pay = { op: "compensate", i: b.id };
  p.gold = 9;
  diplomacyCommand(w, p, pay);
  assert.equal(b.gold, gold);
  p.gold = 30;
  diplomacyCommand(w, p, pay);
  diplomacyCommand(w, p, pay);
  tickDiplomacy(w);
  assert.equal(b.gold, gold + 10);
  assert.equal(p.gold, 20);
  assert.equal(standing(w, b.id, p.id).grievances, 0);
  assert.equal(p.relations[b.id], 0);
  assert.equal(openCase(w, p, b), undefined);
});
test("merchant quotes follow the known actor, while standing orders keep essential supplies accessible", () => {
  const { w, p, b } = fixture();
  p.zone = "Crossroads";
  const base = supplierPrice(w, p, "wood");
  socialEvent(w, "harm", actorId(p), founderKey(b), undefined, []);
  assert.equal(supplierPrice(w, p, "wood"), base);
  socialEvent(w, "harm", actorId(p), merchantId(w), undefined, []);
  assert.equal(supplierPrice(w, p, "wood"), base + 1);
  p.workers = 1;
  ensureResidents(p);
  p.controlledCharacterId = p.residents[0].id;
  assert.equal(supplierPrice(w, p, "wood"), base);
  delete p.controlledCharacterId;
  p.civilian.contacts.traveler = { x: 15, y: 16, hp: 0 };
  assert.equal(travelerAt(w)?.x, 15);
  command(w, p, { op: "fieldImport", key: "wood" });
  assert.equal(p.wood, 0);
  w.t = daylightTicks;
  command(w, p, { op: "fieldImport", key: "wood" });
  assert.equal(p.wood, 10);
  assert.equal(p.gold, 100 - base);
});
test("a staffed AI counter requotes after learning about the buyer and rejects the stale price", () => {
  const { w, p, b } = fixture();
  ensureResidents(b);
  const r = b.residents[0];
  const site = {
    id: w.publicWorks.next++,
    kind: "stall" as const,
    x: 0,
    y: 0,
    zone: "Crossroads",
    owner: b.id,
    hp: 80,
    maxHP: 80,
    built: true,
    rubble: false,
    stage: 1,
    progress: 0,
    contributions: {},
    paid: {},
    stock: {},
  };
  w.publicWorks.sites.push(site);
  Object.assign(r, {
    x: 0,
    y: 0,
    assignment: { role: "merchant", site: site.id, arrived: true },
    escort: { zone: site.zone, protectedUntil: 0 },
  });
  Object.assign(p, { zone: site.zone, x: 0, y: 0 });
  const l = {
    id: w.commerce.next++,
    stack: { id: "food" as const, amount: 2 },
    price: 10,
  };
  w.commerce.stalls.push({
    id: site.id,
    gold: 0,
    offline: false,
    open: 6,
    close: 22,
    listings: [l],
  });
  const quote = () => quotePrice(l, stallTerms(w, site, p).adjustment);
  assert.equal(quote(), 10);
  socialEvent(w, "harm", actorId(p), residentId(b, r), undefined, []);
  assert.equal(quote(), 11);
  const buy = { op: "stallBuy", i: site.id, x: l.id, y: 10 };
  command(w, p, buy);
  assert.equal(p.food, 0);
  command(w, p, { ...buy, y: quote() });
  assert.equal(p.food, 2);
  assert.equal(stallFor(w, site.id)?.gold, 11);
  assert.equal(p.gold, 89);
});
test("standing and treaties migrate, round-trip, decay in game time and reject impossible saves", () => {
  const run = preset("fresh"),
    w = run.world,
    p = w.players[0];
  Reflect.deleteProperty(w, "diplomacy");
  restoreDiplomacy(w);
  p.gold = 50;
  command(w, p, { op: "gift", i: 1 });
  diplomacyCommand(w, p, { op: "accord", key: "trade", i: 1 });
  const restored = decodeRun(encodeRun(run)).world;
  assert.ok(agreed(restored, 0, 1, "trade"));
  const state = standing(restored, 1, 0);
  state.reliance = 4;
  state.threat = 7;
  restored.t = dayTicks;
  tickDiplomacy(restored);
  assert.equal(state.reliance, 2);
  assert.equal(state.threat, 2);
  state.trust = 101;
  assert.throws(() => restoreDiplomacy(restored));
});

test("cooperation grants construction and guest facilities only by agreement; storage remains private", () => {
  const run = preset("build"),
    w = run.world,
    [p, b] = w.players;
  Object.assign(p, {
    zone: "Outskirts",
    gold: 70,
    x: 0,
    y: 0,
    wood: 12,
    fiber: 6,
    food: 4,
    rest: 40,
  });
  command(w, p, { op: "gift", i: 1 });
  const site = {
    id: w.publicWorks.next++,
    kind: "camp" as const,
    x: 0,
    y: 0,
    zone: p.zone,
    owner: b.id,
    hp: 0,
    maxHP: 60,
    built: false,
    rubble: false,
    paid: {},
    contributions: {},
    progress: 0,
    stage: 0,
    stock: {},
  };
  w.publicWorks.sites.push(site);
  command(w, p, { op: "publicWork", i: site.id });
  assert.equal(p.wood, 12);
  command(w, p, { op: "accord", key: "works", i: b.id });
  for (let n = 0; n < 10 && !site.built; n++) {
    w.t = Math.max(w.t, p.cool);
    command(w, p, { op: "publicWork", i: site.id });
  }
  assert.ok(site.built);
  assert.equal(p.wood, 6);
  assert.ok(
    w.social.events.some(
      (e) =>
        e.kind === "build" &&
        e.actor === actorId(p) &&
        e.target === founderKey(b),
    ),
  );
  w.t = p.cool;
  command(w, p, { op: "publicUse", i: site.id });
  assert.equal(p.rest, 40);
  command(w, p, { op: "accord", key: "access", i: b.id });
  command(w, p, { op: "publicUse", i: site.id });
  assert.equal(p.rest, 65);
  assert.equal(p.food, 3);
  const shed = {
    ...site,
    kind: "storage" as const,
    stock: { wood: 8 },
    id: w.publicWorks.next++,
  };
  w.publicWorks.sites.push(shed);
  command(w, p, { op: "publicTake", i: shed.id, key: "wood" });
  assert.equal(shed.stock.wood, 8);
  command(w, p, { op: "endAccord", key: "access", i: b.id });
  w.t = p.cool;
  command(w, p, { op: "publicUse", i: site.id });
  assert.equal(p.rest, 65);
});
test("previous market stock and neutral quotes survive restores without historical social data", () => {
  const run = preset("marketday"),
    w = run.world,
    p = w.players[0];
  const price = supplierPrice(w, p, "food");
  p.gold = 50;
  command(w, p, { op: "fieldImport", key: "food" });
  const remaining = w.commerce.supplier.lots.food;
  assert.equal(remaining, 31);
  const raw = JSON.parse(encodeRun(run));
  delete raw.world.diplomacy;
  delete raw.world.social;
  for (const a of raw.world.players) delete a.civilian;
  const loaded = decodeRun(JSON.stringify(raw)).world;
  assert.equal(supplierPrice(loaded, loaded.players[0], "food"), price);
  assert.equal(loaded.commerce.supplier.lots.food, 31);
  assert.equal(loaded.players[0].gold, 50 - price);
  assert.deepEqual(loaded.diplomacy.treaties, []);
});
test("raiding creates one claim and voids economic agreements, without affecting other towns", () => {
  const { w, p, b, other } = fixture();
  command(w, p, { op: "gift", i: b.id });
  command(w, p, { op: "accord", key: "trade", i: b.id });
  assert.ok(agreed(w, p.id, b.id, "trade"));
  p.food = 15;
  command(w, p, { op: "attack", i: b.id });
  assert.equal(p.food, 0);
  assert.equal(p.relations[b.id], -30);
  assert.equal(standing(w, b.id, p.id).threat, 35);
  assert.equal(standing(w, other.id, p.id).threat, 0);
  assert.ok(!agreed(w, p.id, b.id, "trade"));
  assert.equal(w.diplomacy.cases.length, 1);
});
test("pending accords pause with either party offline, then lapse without duplicating a new proposal", () => {
  const w = world(5174, true),
    p = w.players[0],
    guest = joinTown(w, 2);
  p.customized = guest.customized = true;
  command(w, p, { op: "accord", key: "trade", i: guest.id });
  const expires = w.diplomacy.treaties[0].expires;
  for (let i = 0; i < 20; i++) tick(w, new Set([p.id]));
  assert.equal(w.diplomacy.treaties[0].expires, expires + 20);
  tick(w, new Set([p.id, guest.id]));
  w.t = expires + 21;
  command(w, guest, { op: "accord", key: "trade", i: p.id });
  assert.equal(w.diplomacy.treaties.length, 1);
  assert.ok(!agreed(w, p.id, guest.id, "trade"));
  restoreDiplomacy(w);
});
test("an old hosted copy starts with no inherited memories, proposals or injected treaty parties", () => {
  const { w, p, other } = fixture();
  command(w, p, { op: "gift", i: other.id });
  command(w, p, { op: "accord", key: "access", i: other.id });
  const projected = forHosting(w);
  assert.equal(projected.diplomacy.treaties.length, 0);
  assert.equal(projected.social.events.length, 0);
  const old = JSON.parse(JSON.stringify(w));
  delete old.social;
  delete old.diplomacy;
  for (const a of old.players) delete a.civilian;
  const copy = copyCampaign(old);
  assert.deepEqual(copy.diplomacy.standings, []);
  assert.deepEqual(copy.social.events, []);
  projected.diplomacy.treaties.push({
    from: 0,
    to: 2,
    kind: "trade",
    active: true,
    expires: 0,
  });
  assert.throws(() => copyCampaign(projected), /validate/);
});
