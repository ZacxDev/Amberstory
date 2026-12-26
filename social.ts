import { dayTicks } from "./clock.ts";
import { actorId, people, townOf, type Person } from "./social-identity.ts";
import { dist, type World, type Point } from "./world.ts";
import {
  newSocial,
  type EventKind,
  type Incident,
  type Memory,
  type Scores,
  type Opinion,
  type SocialState,
  type Tie,
} from "./social-state.ts";
export { newSocial };
export type { EventKind, Incident, Memory, Opinion, SocialState };
const traits = [
  "Compassionate",
  "Loyal",
  "Ambitious",
  "Forgiving",
  "Suspicious",
  "Sociable",
  "Courageous",
  "Pragmatic",
] as const;
function hash(w: World, key: string) {
  let n = w.terrain.seed;
  for (let i = 0; i < key.length; i++)
    n = Math.imul(n ^ key.charCodeAt(i), 16777619);
  return (n ^ (n >>> 16)) >>> 0;
}
export const personality = (w: World, id: string) =>
  traits[hash(w, id) % traits.length];
const axes = ["affection", "trust", "respect", "fear"] as const;
const clamp = (n: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, n));
const pair = (a: string, b: string) => a + "|" + b;
// affection, trust, respect, fear. Only the actor is blamed for a personal act.
const effects: Record<EventKind, number[]> = {
  harm: [-25, -36, -15, 36],
  kill: [-68, -80, -36, 65],
  rescue: [32, 28, 20, -16],
  help: [14, 10, 6, -4],
  gift: [9, 4, 1, -2],
  trade: [2, 4, 2, 0],
  raid: [-32, -45, -8, 26],
  pact: [5, 12, 8, -8],
  defend: [12, 10, 16, -6],
  build: [5, 5, 10, 0],
  neglect: [-8, -12, -6, 2],
  promise: [8, 17, 7, -6],
  betray: [-16, -30, -13, 6],
  repair: [10, 9, 5, -12],
  chat: [2, 1, 0, 0],
  work: [2, 2, 1, 0],
  protect: [-10, -20, -8, 10],
};
export const descriptions: Record<EventKind, string> = {
  harm: "attacked",
  kill: "killed",
  rescue: "revived",
  help: "shared food with",
  gift: "gave a gift to",
  trade: "traded with",
  raid: "sent raiders against",
  pact: "signed an agreement with",
  defend: "defended",
  build: "completed a public project for",
  neglect: "neglected",
  promise: "kept a promise to",
  betray: "broke a promise to",
  repair: "made amends to",
  chat: "talked with",
  work: "worked alongside",
  protect: "shielded an offender from accountability to",
};
const serious = (k: EventKind) =>
  ["kill", "harm", "rescue", "raid", "betray", "protect"].includes(k);
const news = (k: EventKind) => !["work", "chat", "trade"].includes(k);
function describe(s: Scores): Opinion {
  const label =
    s.fear >= 40
      ? s.trust < 0
        ? "Afraid"
        : "Wary"
      : s.trust <= -48
        ? "Hostile"
        : s.trust < -12
          ? "Distrustful"
          : s.affection >= 50 && s.trust >= 40
            ? "Close friend"
            : s.affection >= 21
              ? "Friendly"
              : s.trust >= 20
                ? "Trusting"
                : s.respect >= 25
                  ? "Respectful"
                  : s.affection < -12
                    ? "Cold"
                    : "Neutral";
  return { ...s, label };
}
export function opinion(w: World, a: string, b: string): Opinion {
  const id = pair(a, b),
    s = w.social;
  if (s?.perceived?.[id]) return s.perceived[id];
  const tie = s?.ties[id];
  // Deterministic, directional starting relationships without a pair matrix.
  const neighbors = townOf(a) >= 0 && townOf(a) === townOf(b);
  const seed = neighbors ? hash(w, id) : 0;
  const base = neighbors
    ? {
        trust: 3 + (seed % 9),
        affection: 1 + ((seed >>> 6) % 24),
        respect: 3 + ((seed >>> 10) % 12),
        fear: 0,
      }
    : { trust: 0, affection: 0, respect: 0, fear: 0 };
  if (!tie) return describe(base);
  const days = Math.max(0, Math.floor((w.t - tie.updated) / dayTicks));
  const forgiveness = personality(w, a) === "Forgiving" ? 2 : 1;
  return describe({
    trust:
      tie.trust < 0 ? Math.min(0, tie.trust + days * forgiveness) : tie.trust,
    affection:
      tie.affection < 0
        ? Math.min(0, tie.affection + days * forgiveness)
        : tie.affection,
    respect: tie.respect,
    fear: Math.max(0, tie.fear - days * 3),
  });
}
export function reputation(w: World, town: number, subject: string) {
  if (w.social.local?.[town]) return w.social.local[town];
  const total: Scores = { trust: 0, affection: 0, respect: 0, fear: 0 };
  let known = 0;
  for (const n of people(w)) {
    if (
      n.town !== town ||
      n.id === subject ||
      !w.social.ties[pair(n.id, subject)]
    )
      continue;
    const o = opinion(w, n.id, subject);
    known++;
    for (const k of axes) total[k] += o[k];
  }
  for (const k of axes) total[k] = Math.round(total[k] / Math.max(known, 1));
  const label = !known
    ? "Unknown"
    : total.fear > 30
      ? "Dangerous"
      : total.trust < -10
        ? "Unreliable"
        : total.respect > 25
          ? "Protective"
          : total.trust >= 18
            ? "Dependable"
            : total.affection > 14
              ? "Generous"
              : "Familiar";
  return { ...total, known, label };
}
function react(
  w: World,
  observer: string,
  e: Incident,
  weight: number,
  upgrade = false,
) {
  const mutual =
    e.kind === "work" ||
    e.kind === "chat" ||
    e.kind === "trade" ||
    e.kind === "pact";
  const subject = observer === e.actor && mutual ? e.target : e.actor;
  if (subject === observer) return;
  const direct = observer === e.target || observer === e.actor;
  const o = opinion(w, observer, subject);
  const key = pair(observer, subject),
    kind = e.kind,
    old = w.social.ties[key];
  const next: Tie = {
    trust: o.trust,
    affection: o.affection,
    respect: o.respect,
    fear: o.fear,
    updated: w.t,
    last: old?.last ?? {},
  };
  const last = next.last[kind];
  const trait = personality(w, observer);
  const violent = kind === "harm" || kind === "kill" || kind === "raid";
  const friend = !direct && opinion(w, observer, e.target).affection >= 21;
  let scale = weight * (direct ? 1 : friend ? 1 : 0.58);
  if ((friend && trait === "Loyal") || (violent && trait === "Compassionate"))
    scale *= 1.35;
  if (
    (trait === "Pragmatic" && kind === "trade") ||
    (trait === "Sociable" && kind === "chat")
  )
    scale *= 1.5;
  if (
    !upgrade &&
    !serious(kind) &&
    last !== undefined &&
    w.t - last < dayTicks
  ) {
    if (w.t - last < dayTicks / 4) return;
    scale *= 0.25;
  }
  for (const [i, k] of axes.entries()) {
    const mult =
      k === "fear" && trait === "Courageous"
        ? 0.45
        : k === "respect" && trait === "Ambitious"
          ? 1.4
          : 1;
    next[k] = clamp(
      o[k] + Math.round(effects[kind][i] * scale * mult),
      i < 2 ? -100 : 0,
    );
  }
  if (!upgrade) next.last[kind] = w.t;
  w.social.ties[key] = next;
}
function remember(w: World, id: string, e: Incident, m: Memory) {
  const s = w.social,
    list = (s.memories[id] ??= []);
  if (list.length >= 32) {
    const idx = list.findIndex(
      (a) => !serious(incident(w, a.id)?.kind ?? "work"),
    );
    const [lost] = list.splice(idx < 0 ? 0 : idx, 1);
    (s.forgotten[id] ??= []).push(lost.id);
  }
  list.push(m);
  react(w, id, e, m.confidence / 100);
}
// This index is runtime-only. Every record still lives in the save.
const lookup = new WeakMap<SocialState, Map<number, Incident>>();
function incident(w: World, id: number) {
  const s = w.social;
  let index = lookup.get(s);
  if (!index) {
    index = new Map(s.events.map((e) => [e.id, e]));
    lookup.set(s, index);
  }
  return index.get(id);
}
function retire(s: SocialState) {
  if (s.events.length < 512) return;
  const first = s.events.findIndex((e) => !serious(e.kind));
  const [old] = s.events.splice(first < 0 ? 0 : first, 1);
  lookup.get(s)?.delete(old.id);
  for (const key of Object.keys(s.memories)) {
    const list = s.memories[key],
      index = list.findIndex((m) => m.id === old.id);
    if (index >= 0) list.splice(index, 1);
    if (!list.length) delete s.memories[key];
  }
  for (const [key, ids] of Object.entries(s.forgotten)) {
    const i = ids.indexOf(old.id);
    if (i >= 0) ids.splice(i, 1);
    if (!ids.length) delete s.forgotten[key];
  }
}
type Location = Point & { zone: string; room?: number };
export function socialEvent(
  w: World,
  kind: EventKind,
  actor: string,
  target: string,
  at?: Location,
  witnesses?: string[],
): number {
  const s = w.social;
  if (!actor || !target || actor === target || !Object.hasOwn(effects, kind))
    return 0;
  const prev = s.ties[pair(target, actor)]?.last[kind];
  if (!serious(kind) && prev !== undefined && w.t - prev < dayTicks / 4)
    return 0;
  const list = people(w),
    a = list.find((n) => n.id === actor),
    b = list.find((n) => n.id === target);
  const place = at ?? a ?? b;
  if (!place) return 0;
  const name = (id: string, n?: Person) =>
    n?.name ??
    w.players.flatMap((p) => p.civilian?.lost ?? []).find((v) => v.id === id)
      ?.name ??
    "A traveler";
  retire(s);
  const e: Incident = {
    id: s.next++,
    kind,
    actor,
    target,
    t: w.t,
    zone: place.zone,
    x: place.x,
    y: place.y,
    room: place.room ?? a?.room ?? 0,
    actorName: name(actor, a),
    targetName: name(target, b),
  };
  s.events.push(e);
  lookup.get(s)?.set(e.id, e);
  const observers =
    witnesses ??
    (news(kind)
      ? list
          .filter(
            (n) =>
              n.hp > 0 &&
              (!n.contact || n.town < 0 || n.town === townOf(actor)) &&
              n.zone === e.zone &&
              n.room === e.room &&
              dist(n, e) <= 210,
          )
          .map((n) => n.id)
      : []);
  for (const id of new Set([actor, target, ...observers])) {
    remember(w, id, e, {
      id: e.id,
      via: id,
      t: w.t,
      source: id === actor || id === target ? "direct" : "witness",
      confidence: 100,
      root: id,
    });
  }
  return e.id;
}
export function tell(
  w: World,
  id: number,
  speaker: string,
  listener: string,
): boolean {
  const s = w.social,
    e = incident(w, id),
    account = s.memories[speaker]?.find((m) => m.id === id);
  if (
    !e ||
    !account ||
    listener === speaker ||
    !news(e.kind) ||
    s.forgotten[listener]?.includes(id)
  )
    return false;
  const prior = s.memories[listener]?.find((m) => m.id === id);
  if (prior) {
    if (
      prior.root === account.root ||
      prior.confidence >= 90 ||
      prior.via === speaker ||
      account.confidence < 40
    )
      return false;
    const delta = 90 - prior.confidence;
    prior.source = "corroborated";
    prior.confidence = 90;
    prior.second = account.root;
    prior.t = w.t;
    react(w, listener, e, delta / 100, true);
    return true;
  }
  const report = account.source === "direct" || account.source === "witness";
  const reliability = clamp(
    67 +
      Math.round(opinion(w, listener, speaker).trust * 0.25) -
      (personality(w, listener) === "Suspicious" ? 13 : 0),
    30,
    84,
  );
  const confidence = Math.round((account.confidence * reliability) / 100);
  if (confidence < 16) return false;
  remember(w, listener, e, {
    id,
    via: speaker,
    t: w.t,
    source: report ? "report" : "rumor",
    confidence,
    root: account.root,
  });
  return true;
}
export function gossip(w: World, speaker: string, listener: string): number {
  const list = w.social.memories[speaker];
  if (!list?.length) return 0;
  for (const urgent of [true, false])
    for (let i = list.length - 1; i >= 0; i--) {
      const m = list[i],
        e = incident(w, m.id);
      if (
        e &&
        news(e.kind) &&
        serious(e.kind) === urgent &&
        w.t - e.t < dayTicks * (urgent ? 10 : 3) &&
        tell(w, e.id, speaker, listener)
      )
        return e.id;
    }
  return 0;
}
export function tickSocial(w: World) {
  const s = w.social;
  if (!s.promises.length && w.t % 400) return;
  // Private characters and their obligations freeze with an offline town.
  for (const task of s.promises)
    if (w.players[townOf(task.actor)]?.offline) task.due++;
  for (const task of s.promises.filter((t) => t.due <= w.t))
    socialEvent(w, "betray", task.actor, task.target, undefined, []);
  s.promises = s.promises.filter((t) => t.due > w.t);
  if (w.t % 400) return;
  if (w.t % dayTicks === 0) {
    // Retire old incidental acquaintances first. Never prune a recent
    // grievance, nor a strong friendship simply because a town is large.
    for (const [k, tie] of Object.entries(s.ties)) {
      if (
        w.t - tie.updated > dayTicks * 30 &&
        tie.fear === 0 &&
        tie.trust >= 0 &&
        tie.trust < 20 &&
        tie.affection < 25 &&
        tie.respect < 25
      )
        delete s.ties[k];
    }
  }
  const all = people(w).filter((n) => n.hp > 0);
  const grid = new Map<string, Person[]>();
  const bucket = (n: Person, x = 0, y = 0) =>
    [n.zone, n.room, Math.floor(n.x / 150) + x, Math.floor(n.y / 150) + y].join(
      "/",
    );
  for (const n of all) {
    const k = bucket(n);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k)!.push(n);
  }
  // Rotate speakers. Bound both the number of conversations and local searches.
  const turn = Math.floor(w.t / 400);
  for (let i = 0; i < Math.min(8, all.length); i++) {
    const a = all[(turn * 7 + i) % all.length];
    if (a.controlled && !w.players[a.town]?.bot) continue;
    const near: Person[] = [];
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const group = grid.get(bucket(a, dx, dy));
        if (group)
          for (let j = 0; j < Math.min(12, group.length); j++) {
            const b = group[(turn + j) % group.length];
            if (
              a !== b &&
              dist(a, b) <= 145 &&
              !(
                a.town !== b.town &&
                ((a.contact && a.town >= 0) || (b.contact && b.town >= 0))
              )
            )
              near.push(b);
          }
      }
    if (!near.length) continue;
    const b = near[hash(w, a.id + ":" + turn) % near.length];
    if (opinion(w, a.id, b.id).fear >= 45) continue;
    if (gossip(w, a.id, b.id)) continue;
    if (b.controlled || !a.resident || !b.resident || turn % 6 !== 0) continue;
    socialEvent(
      w,
      a.resident!.job === "idle" || b.resident!.job === "idle"
        ? "chat"
        : "work",
      a.id,
      b.id,
      a,
      [],
    );
  }
}

// Snapshot validation treats identities as opaque world-local keys. A person
// may have left or died, so the historical roster is not the set of live NPCs.
export function restoreSocial(w: World) {
  const s = (w.social ??= newSocial());
  const valid = (id: string) =>
    typeof id === "string" &&
    id.length <= 64 &&
    /^(?:merchant:\d+|f:\d+|r:\d+:\d+|n:\d+:(?:reed|farm|forge|market|tower|flint|settler|moss|hall|house)(?::s?\d+)?)$/.test(
      id,
    ) &&
    (townOf(id) === -1 || !!w.players[townOf(id)]);
  const time = (n: number) => Number.isSafeInteger(n) && n >= 0 && n <= w.t;
  const bad = (): never => {
    throw Error("Invalid social history");
  };
  const dict = (x: unknown) =>
    !!x && typeof x === "object" && !Array.isArray(x);
  if (
    s.version !== 1 ||
    s.local !== undefined ||
    s.perceived !== undefined ||
    !Number.isSafeInteger(s.next) ||
    s.next <= 0 ||
    !Array.isArray(s.events) ||
    s.events.length > 512 ||
    !Array.isArray(s.promises) ||
    !dict(s.ties) ||
    !dict(s.memories) ||
    !dict(s.forgotten)
  )
    bad();
  const ids = new Set<number>();
  let last = 0;
  const safe = (v: string) =>
    typeof v === "string" && v.length <= 120 && !/[<>&"]/.test(v);
  for (const e of s.events) {
    if (
      !e ||
      !Number.isSafeInteger(e.id) ||
      e.id <= last ||
      e.id >= s.next ||
      !Object.hasOwn(effects, e.kind) ||
      !time(e.t) ||
      !valid(e.actor) ||
      !valid(e.target) ||
      e.actor === e.target ||
      !safe(e.actorName) ||
      !safe(e.targetName) ||
      !safe(e.zone) ||
      !Number.isFinite(e.x) ||
      !Number.isFinite(e.y) ||
      !Number.isSafeInteger(e.room) ||
      e.room < 0
    )
      bad();
    ids.add(e.id);
    last = e.id;
  }
  for (const [id, list] of Object.entries(s.memories)) {
    if (
      !valid(id) ||
      !Array.isArray(list) ||
      list.length > 32 ||
      new Set(list.map((m) => m.id)).size !== list.length
    )
      bad();
    for (const m of list) {
      if (
        !m ||
        !ids.has(m.id) ||
        !valid(m.via) ||
        !valid(m.root) ||
        (m.second !== undefined && !valid(m.second)) ||
        !time(m.t) ||
        !Number.isInteger(m.confidence) ||
        m.confidence < 1 ||
        m.confidence > 100 ||
        !["direct", "witness", "report", "rumor", "corroborated"].includes(
          m.source,
        )
      )
        bad();
    }
  }
  for (const [key, values] of Object.entries(s.forgotten)) {
    if (
      !valid(key) ||
      !Array.isArray(values) ||
      values.length > 512 ||
      !values.every((id) => ids.has(id))
    )
      bad();
  }
  for (const [key, v] of Object.entries(s.ties)) {
    const pair = key.split("|");
    if (
      pair.length !== 2 ||
      !pair.every(valid) ||
      pair[0] === pair[1] ||
      !v ||
      !time(v.updated) ||
      !dict(v.last) ||
      !axes.every(
        (k, i) =>
          Number.isInteger(v[k]) && clamp(v[k], i < 2 ? -100 : 0) === v[k],
      ) ||
      !Object.entries(v.last).every(
        ([k, t]) => Object.hasOwn(effects, k) && time(t),
      )
    )
      bad();
  }
  const promised = new Set<string>();
  for (const task of s.promises) {
    if (
      !task ||
      !valid(task.actor) ||
      !valid(task.target) ||
      task.actor === task.target ||
      !Number.isSafeInteger(task.due) ||
      task.due < 0 ||
      task.due > w.t + dayTicks ||
      promised.has(task.actor)
    )
      bad();
    promised.add(task.actor);
  }
}
export function forgetSocialTown(w: World, seat: number) {
  const s = w.social;
  if (!s) return;
  lookup.delete(s);
  const keep = (id: string) => townOf(id) !== seat;
  s.events = s.events.filter((e) => keep(e.actor) && keep(e.target));
  const ids = new Set(s.events.map((e) => e.id));
  for (const [k, ms] of Object.entries(s.memories)) {
    if (!keep(k)) delete s.memories[k];
    else
      s.memories[k] = ms.filter(
        (m) =>
          ids.has(m.id) &&
          keep(m.via) &&
          keep(m.root) &&
          (!m.second || keep(m.second)),
      );
  }
  for (const [k, ms] of Object.entries(s.forgotten)) {
    if (!keep(k)) delete s.forgotten[k];
    else s.forgotten[k] = ms.filter((id) => ids.has(id));
  }
  for (const k of Object.keys(s.ties))
    if (!k.split("|").every(keep)) delete s.ties[k];
  s.promises = s.promises.filter((t) => keep(t.actor) && keep(t.target));
}
export function socialView(w: World, id: number): SocialState {
  const viewer = w.players[id],
    out = newSocial();
  if (!viewer) return out;
  const active = actorId(viewer),
    src = w.social;
  const memories = src.memories[active] ?? [];
  const ids = new Set(memories.map((m) => m.id));
  out.events = src.events.filter((e) => ids.has(e.id));
  out.memories[active] = memories.map((m) => ({
    id: m.id,
    via: m.via,
    source: m.source,
    t: m.t,
    confidence: m.confidence,
    root: m.via,
  }));
  out.promises = src.promises.filter(
    (t) => t.actor === active || t.target === active,
  );
  out.perceived = {};
  out.local = Object.fromEntries(
    w.players.map((t) => [t.id, reputation(w, t.id, active)]),
  );
  for (const key of Object.keys(src.ties)) {
    const [a, b] = key.split("|");
    if (a === active || b === active) out.perceived[key] = opinion(w, a, b);
  }
  return out;
}
