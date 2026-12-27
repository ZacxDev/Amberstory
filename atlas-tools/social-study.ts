// Synthetic fixtures only. Never inspect a player's save, a room, or the
// contents of local review notes when generating this public report.
import { dayTicks } from "../clock.ts";
const monthDays=30; // Keep the original social comparison window.
import { preset, encodeRun, decodeRun } from "../playtest.ts";
import { command, type World } from "../world.ts";
import { actorId, residentId } from "../social-identity.ts";
import {
  opinion,
  reputation,
  socialEvent,
  tell,
  tickSocial,
  gossip as exchange,
} from "../social.ts";
import type { CampaignCheck } from "./campaign.ts";

const period = 400;
function fixture() {
  const run = preset("town"),
    w = run.world,
    p = w.players[0];
  // Keep residents in speaking range. The founder waits across the map.
  p.x = -405;
  p.y = -270;
  const residents = p.residents.map((r, i) => {
    r.x = i * 13;
    r.y = 30;
    return { id: residentId(p, r), name: r.name, role: r.job };
  });
  return { run, w, p, residents };
}
function incidentStudy(checks: CampaignCheck[]) {
  const { run, w, p, residents } = fixture();
  const [target, first, second, listener, neighbor] = residents;
  const actor = actorId(p);
  p.x = 0;
  p.y = 45;
  const away = p.residents[3];
  away.x = 520;
  away.y = 150;
  const relay = p.residents[4];
  relay.x = 530;
  relay.y = 150;
  const other = opinion(w, listener.id, actor),
    before = opinion(w, first.id, actor);
  const incident = socialEvent(w, "harm", actor, target.id, {
    x: p.x,
    y: p.y,
    zone: p.zone,
  });
  const memory = (id: string) =>
    w.social.memories[id]?.find((m) => m.id === incident);
  const witness = opinion(w, first.id, actor);
  const stage = (name: string, via: string) => {
    const m = memory(listener.id);
    return {
      name,
      via,
      source: m?.source ?? "unknown",
      confidence: m?.confidence ?? 0,
      trust: opinion(w, listener.id, actor).trust,
      copies:
        w.social.memories[listener.id]?.filter((m) => m.id === incident)
          .length ?? 0,
    };
  };
  const unseen = stage("Outside the clearing", "");
  const record = (key: string, title: string, ok: boolean, detail: string) =>
    checks.push({
      id: "social-" + key,
      title,
      status: ok ? "pass" : "fail",
      detail,
    });
  record(
    "witness",
    "Witnessed and unseen harm",
    memory(first.id)?.source === "witness" &&
      memory(second.id)?.source === "witness" &&
      !memory(listener.id) &&
      witness.trust < before.trust &&
      other.trust === unseen.trust,
    first.name +
      " witnessed harm and trust changed from " +
      before.trust +
      " to " +
      witness.trust +
      ". " +
      listener.name +
      " was away and trust changed from " +
      other.trust +
      " to " +
      unseen.trust +
      ".",
  );
  away.x = 34;
  away.y = 31;
  const told = exchange(w, first.id, listener.id) === incident;
  const heard = stage("First report", first.name);
  relay.x = 52;
  relay.y = 30;
  const passed = exchange(w, listener.id, neighbor.id) === incident;
  const rumor = memory(neighbor.id);
  const confidence = rumor?.confidence ?? 0;
  const loop = tell(w, incident, neighbor.id, listener.id);
  record(
    "relay",
    "Second-hand news retains the original witness",
    passed &&
      rumor?.source === "rumor" &&
      rumor.root === first.id &&
      confidence > 0 &&
      confidence < heard.confidence &&
      !loop,
    listener.name +
      " told " +
      neighbor.name +
      " about the same incident. Confidence fell from " +
      heard.confidence +
      "% to " +
      confidence +
      "%. A report returning along that path does not count as independent evidence.",
  );
  const again = tell(w, incident, first.id, listener.id);
  const repeated = stage("Same witness again", first.name);
  record(
    "repeat",
    "No double counting of repeated reports",
    told &&
      !again &&
      heard.copies === 1 &&
      repeated.copies === 1 &&
      repeated.confidence === heard.confidence &&
      repeated.trust === heard.trust,
    listener.name +
      " holds " +
      repeated.copies +
      " memory after hearing the same account twice. Confidence went from " +
      heard.confidence +
      " to " +
      repeated.confidence +
      ".",
  );
  const independently = tell(w, incident, second.id, listener.id);
  const confirmed = stage("Independent confirmation", second.name);
  record(
    "confirm",
    "Independent corroboration",
    independently &&
      confirmed.copies === 1 &&
      confirmed.confidence > repeated.confidence,
    second.name +
      " also witnessed the incident. Confidence went from " +
      repeated.confidence +
      " to " +
      confirmed.confidence +
      ".",
  );
  const beforeSwitch = opinion(w, listener.id, actor);
  const alternate = opinion(w, listener.id, first.id);
  command(w, p, { op: "switchCharacter", i: p.residents[1].id });
  const saved = decodeRun(encodeRun(run)).world;
  const current = actorId(saved.players[0]);
  const same = (a: ReturnType<typeof opinion>, b: ReturnType<typeof opinion>) =>
    a.trust === b.trust &&
    a.affection === b.affection &&
    a.fear === b.fear &&
    a.respect === b.respect;
  record(
    "switch",
    "Personal opinions after switching and reloading",
    current === first.id &&
      same(opinion(saved, listener.id, actor), beforeSwitch) &&
      same(opinion(saved, listener.id, current), alternate),
    "Switched from the founder to " +
      first.name +
      " and loaded a checkpoint. " +
      listener.name +
      "’s trust in the founder is " +
      opinion(saved, listener.id, actor).trust +
      " and trust in " +
      first.name +
      " is " +
      opinion(saved, listener.id, current).trust +
      ".",
  );
  return {
    relay: { name: neighbor.name, confidence },
    target: target.name,
    listener: listener.name,
    first: first.name,
    second: second.name,
    stages: [unseen, heard, repeated, confirmed],
  };
}

export function socialStudy() {
  const checks: CampaignCheck[] = [];
  const { run, w, p, residents } = fixture();
  const ids = new Set(residents.map((r) => r.id));
  const start = w.t;
  const initial = edges(w);
  function edges(state: World) {
    return residents.flatMap((observer) =>
      residents
        .filter((subject) => subject.id !== observer.id)
        .map((subject) => ({
          observer: observer.id,
          subject: subject.id,
          ...opinion(state, observer.id, subject.id),
        })),
    );
  }
  // The game limits retained memories. Capture new local incidents at the
  // cadence they happen, before older entries are pruned.
  const history: {
    day: number;
    tick: number;
    id: number;
    actor: string;
    target: string;
    kind: string;
  }[] = [];
  const days: { day: number; events: number; participants: number }[] = [];
  let last = w.social.next - 1;
  for (let day = 1; day <= monthDays; day++) {
    const count = history.length,
      active = new Set<string>();
    for (
      let t = Math.floor(w.t / period) * period + period;
      t <= start + day * dayTicks;
      t += period
    ) {
      w.t = t;
      tickSocial(w);
      for (const a of w.social.events) {
        if (a.id <= last || !ids.has(a.actor) || !ids.has(a.target)) continue;
        history.push({
          day,
          tick: a.t,
          id: a.id,
          actor: a.actor,
          target: a.target,
          kind: a.kind,
        });
        active.add(a.actor);
        active.add(a.target);
      }
      last = w.social.next - 1;
    }
    days.push({
      day,
      events: history.length - count,
      participants: active.size,
    });
  }
  w.t = start + monthDays * dayTicks;
  const final = edges(w);
  const retained = w.social.events.filter(
    (a) => ids.has(a.actor) && ids.has(a.target),
  ).length;
  const loaded = decodeRun(encodeRun(run)).world;
  checks.push({
    id: "social-retention",
    title: "A month of social history survives a checkpoint",
    status:
      JSON.stringify(loaded.social) === JSON.stringify(w.social)
        ? "pass"
        : "fail",
    detail:
      "The simulation retained " +
      retained +
      " of " +
      history.length +
      " local incidents. Saved events, opinions and individual memories were compared after reloading.",
  });
  const relationships = final.map((r, i) => ({
    ...r,
    initial: initial[i].trust,
  }));
  const standing = residents.map(({ id }) => ({
    subject: id,
    ...reputation(w, p.id, id),
  }));
  const changed = final.filter(
    (r, i) =>
      r.trust !== initial[i].trust ||
      r.affection !== initial[i].affection ||
      r.respect !== initial[i].respect ||
      r.fear !== initial[i].fear,
  );
  const activeDays = days.filter((d) => d.events > 0).length;
  checks.push({
    id: "social-month",
    title: "Independent resident interactions over one month",
    status:
      activeDays > 1 && days.at(-1)!.events > 0 && changed.length > 0
        ? "pass"
        : "fail",
    detail:
      history.length +
      " resident incidents on " +
      activeDays +
      " of " +
      monthDays +
      " days changed " +
      changed.length +
      " directional opinions without player actions.",
  });
  const dimensions = ["trust", "affection", "respect", "fear"] as const;
  const averaged = standing.every((total) => {
    const observers = final.filter((r) => r.subject === total.subject);
    return (
      observers.length === total.known &&
      dimensions.every(
        (k) =>
          Math.round(
            observers.reduce((n, r) => n + r[k], 0) / observers.length,
          ) === total[k],
      )
    );
  });
  checks.push({
    id: "social-reputation",
    title: "Reputation agrees with personal opinions",
    status: averaged ? "pass" : "fail",
    detail:
      "After one month, compare the game’s four reputation scores for each resident with the rounded means of the other residents’ opinions.",
  });
  const gossip = incidentStudy(checks);
  return {
    seed: w.terrain.seed,
    town: p.name,
    start,
    period,
    dayTicks,
    residents,
    relationships,
    standing,
    history,
    retained,
    days,
    gossip,
    checks,
  };
}
