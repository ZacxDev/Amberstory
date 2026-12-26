import { actorId, founderKey, townOf, people } from "./social-identity.ts";
import { opinion, socialEvent } from "./social.ts";
import { storageRoom, syncStorage } from "./storage.ts";

import { dayTicks } from "./clock.ts";
import { note, type Command, type World, type Player } from "./world.ts";

export type Agreement = "trade" | "defense" | "works" | "access";
export type Standing = {
  town: number;
  other: number;
  trust: number;
  grievances: number;
  reliance: number;
  threat: number;
  reasons: string[];
};
type Treaty = {
  from: number;
  to: number;
  kind: Agreement;
  active: boolean;
  expires: number;
};
type Case = {
  from: number;
  to: number;
  event: number;
  accepted: boolean;
  paid: boolean;
  severity: number;
};
export type Diplomacy = {
  standings: Standing[];
  treaties: Treaty[];
  cases: Case[];
};
export function newDiplomacy(): Diplomacy {
  return { standings: [], treaties: [], cases: [] };
}
export function projectDiplomacy(w: World, id: number): Diplomacy {
  const { standings, treaties, cases } = w.diplomacy;
  return {
    standings: standings.filter((s) => s.town === id || s.other === id),
    treaties: treaties.filter((t) => t.from === id || t.to === id),
    cases: cases.filter((c) => c.from === id || c.to === id),
  };
}
export function forgetTown(w: World, id: number) {
  const d = w.diplomacy;
  if (!d) return;
  d.standings = d.standings.filter((s) => s.town !== id && s.other !== id);
  d.treaties = d.treaties.filter((t) => t.from !== id && t.to !== id);
  d.cases = d.cases.filter((c) => c.from !== id && c.to !== id);
}
export function standing(w: World, town: number, other: number): Standing {
  return (
    w.diplomacy.standings.find((s) => s.town === town && s.other === other) ?? {
      town,
      other,
      trust: 0,
      grievances: 0,
      reliance: 0,
      threat: 0,
      reasons: [],
    }
  );
}
export function agreement(w: World, a: number, b: number, kind: Agreement) {
  return w.diplomacy.treaties.find(
    (t) =>
      t.kind === kind &&
      ((t.from === a && t.to === b) || (t.from === b && t.to === a)) &&
      (t.active || t.expires > w.t),
  );
}
export function agreed(w: World, a: number, b: number, kind: Agreement) {
  return !!agreement(w, a, b, kind)?.active;
}
export function raidBlock(w: World, p: Player, r: Player) {
  return agreed(w, p.id, r.id, "defense")
    ? "End mutual defense before raiding"
    : "";
}

const terms: Agreement[] = ["trade", "defense", "works", "access"];
const score = (n: number) => Math.max(0, Math.min(100, n));
function change(
  w: World,
  town: number,
  other: number,
  why: string,
  trust: number,
  grievances = 0,
  reliance = 0,
  threat = 0,
) {
  if (town === other) return;
  const s = standing(w, town, other);
  if (!w.diplomacy.standings.includes(s)) w.diplomacy.standings.push(s);
  s.trust = Math.max(-100, Math.min(100, s.trust + trust));
  s.grievances = score(s.grievances + grievances);
  s.reliance = score(s.reliance + reliance);
  s.threat = score(s.threat + threat);
  s.reasons = [why, ...s.reasons.filter((x) => x !== why)].slice(0, 4);
}

export function politicalEvent(
  w: World,
  p: Player,
  r: Player,
  kind: "raid" | "pact" | "trade" | "gift",
  seller = founderKey(r),
  at?: { zone: string; x: number; y: number },
) {
  const event = socialEvent(w, kind, actorId(p), seller, at);
  if (kind === "raid") {
    change(w, r.id, p.id, "Sent raiders", -30, 30, 0, 35);
    change(w, p.id, r.id, "Raid declared", -10, 0, 0, 10);
    clearTrade(p, r);
    w.diplomacy.treaties = w.diplomacy.treaties.filter(
      (t) =>
        !(
          (t.from === r.id && t.to === p.id) ||
          (t.to === r.id && t.from === p.id)
        ),
    );
    w.diplomacy.cases.push({
      event,
      from: p.id,
      to: r.id,
      accepted: false,
      paid: false,
      severity: 30,
    });
  } else if (kind === "trade") {
    change(w, r.id, p.id, "Paid for goods", 3, 0, 4, -1);
    change(w, p.id, r.id, "Delivered goods", 3, 0, 6, -1);
  } else if (kind === "gift") {
    change(w, r.id, p.id, "Sent a gift", 10, 0, 0, -3);
  } else {
    change(w, p.id, r.id, "Signed a truce", 4, 0, 0, -5);
    change(w, r.id, p.id, "Signed a truce", 4, 0, 0, -5);
  }
}

export function accordReason(w: World, p: Player, r: Player, kind: Agreement) {
  if (r.offline) return "Town offline";
  if (!r.bot) return "";
  const s = standing(w, r.id, p.id);
  const trust = kind === "defense" ? 20 : 10;
  if (s.grievances > 0 || openCase(w, p, r))
    return "Settle the grievance first";
  if (s.threat > 25) return "Reduce the threat first";
  if (s.trust + (kind === "trade" ? Math.floor(s.reliance / 2) : 0) < trust)
    return (
      "Needs " +
      trust +
      (kind === "trade" ? " trust including half of trade reliance" : " trust")
    );
  return "";
}

function clearTrade(a: Player, b: Player) {
  if (a.tradeWith === b.id) delete a.tradeWith;
  if (b.tradeWith === a.id) delete b.tradeWith;
}
export function openCase(w: World, p: Player, r: Player) {
  return w.diplomacy.cases.find(
    (c) => c.from === p.id && c.to === r.id && !c.paid,
  );
}
export function diplomacyCommand(w: World, p: Player, c: Command): boolean {
  const { op, key = "", i = -1 } = c;
  if (
    ![
      "accord",
      "endAccord",
      "rejectAccord",
      "responsibility",
      "compensate",
    ].includes(op)
  )
    return false;
  const r = w.players[i];
  const say = (message: string) => {
    note(w, p, message);
    return true;
  };
  if (!r || r === p || p.offline || p.dead || !Number.isInteger(i)) return true;
  if (r.offline) return say("Town offline");
  if (op === "responsibility" || op === "compensate") {
    const claim = openCase(w, p, r);
    if (!claim) return say("No unsettled grievance");
    if (op === "responsibility") {
      if (claim.accepted) return say("Already acknowledged");
      claim.accepted = true;
      change(w, r.id, p.id, "Acknowledged responsibility", 4, 0, 0, -4);
      note(w, r, p.name + " accepted responsibility");
      return say(
        "Responsibility acknowledged · Compensation now costs 10 gold",
      );
    }
    const cost = claim.accepted ? 10 : 15;
    if (p.gold < cost || !Number.isSafeInteger(r.gold + cost))
      return say("Need " + cost + " gold");
    p.gold -= cost;
    r.gold += cost;
    claim.paid = true;
    change(w, r.id, p.id, "Paid compensation", 8, -claim.severity, 0, -12);
    socialEvent(w, "repair", actorId(p), founderKey(r));
    note(w, r, p.name + " paid " + cost + " gold in compensation");
    return say("Paid " + cost + " gold to " + r.name);
  }
  const kind = terms.find((k) => k === key);
  if (!kind) return true;
  // Commands may arrive after the expiry tick but before the next sweep.
  w.diplomacy.treaties = w.diplomacy.treaties.filter(
    (t) => t.active || t.expires > w.t,
  );
  const current = agreement(w, p.id, r.id, kind);
  if (op !== "accord") {
    if (
      !current ||
      (op === "rejectAccord" && (current.active || current.to !== p.id)) ||
      (op === "endAccord" && !current.active && current.from !== p.id)
    )
      return true;
    w.diplomacy.treaties.splice(w.diplomacy.treaties.indexOf(current), 1);
    if (current.active) {
      // A pending sale must never change quantity after the buyer confirms.
      if (kind === "trade") clearTrade(p, r);
      change(w, r.id, p.id, "Ended an agreement", -3);
    }
    note(w, r, p.name + " ended the " + kind + " arrangement");
    return say("Arrangement closed");
  }
  if (current?.active || current?.from === p.id) return true;
  const lock = accordReason(w, p, r, kind);
  if (lock) return say(lock);
  const deal = current ?? {
    from: p.id,
    to: r.id,
    kind,
    active: false,
    expires: w.t + 900,
  };
  if (!current) w.diplomacy.treaties.push(deal);
  if (!r.bot && !current) {
    note(w, r, p.name + " proposed " + kind);
    return say("Proposal sent");
  }
  deal.active = true;
  deal.expires = 0;
  if (kind === "trade") clearTrade(p, r);
  socialEvent(w, "pact", actorId(p), founderKey(r));
  note(w, r, p.name + " confirmed " + kind);
  return say("Agreement active · " + kind);
}

// Towns learn of personal wrongdoing only when their own founder has
// credible evidence about a member. Do not broadcast the reporting witness.
function hearCases(w: World) {
  for (const victim of w.players) {
    if (victim.offline) continue;
    const known = w.social.memories[founderKey(victim)];
    if (!known?.length) continue;
    for (const m of known) {
      if (
        m.source === "rumor" ||
        w.diplomacy.cases.some((c) => c.event === m.id)
      )
        continue;
      const event = w.social.events.find((e) => e.id === m.id);
      if (!event || !(event.kind === "kill" || event.kind === "harm")) continue;
      if (townOf(event.target) !== victim.id) continue;
      const from = townOf(event.actor);
      if (from === victim.id || !w.players[from]) continue;
      const severity = event.kind === "kill" ? 30 : 10;
      w.diplomacy.cases.push({
        from,
        to: victim.id,
        event: event.id,
        accepted: false,
        paid: false,
        severity,
      });
      change(
        w,
        victim.id,
        from,
        event.kind === "kill" ? "A member was killed" : "A member was harmed",
        -severity,
        severity,
        0,
        severity,
      );
    }
  }
}
export function tickDiplomacy(w: World) {
  if (w.t % 20 === 0) {
    w.diplomacy.treaties = w.diplomacy.treaties.filter(
      (t) => t.active || t.expires > w.t,
    );
    hearCases(w);
    w.diplomacy.cases = w.diplomacy.cases.filter(
      (c) => !c.paid || w.social.events.some((e) => e.id === c.event),
    );
  }
  if (w.t % dayTicks === 0)
    for (const s of w.diplomacy.standings) {
      if (w.players[s.town].offline || w.players[s.other].offline) continue;
      s.threat = score(s.threat - 5);
      s.reliance = score(s.reliance - 2);
    }
}
export function defenseAid(w: World, p: Player) {
  for (const ally of w.players) {
    if (
      ally === p ||
      ally.offline ||
      ally.name === p.attacker ||
      !agreed(w, p.id, ally.id, "defense")
    )
      continue;
    if (ally.storage.arrow < 5 || storageRoom(p, "arrow") < 5) continue;
    ally.storage.arrow -= 5;
    p.storage.arrow += 5;
    syncStorage(ally);
    syncStorage(p);
    change(w, p.id, ally.id, "Sent five arrows for defense", 3);
    socialEvent(w, "defend", founderKey(ally), founderKey(p));
    note(w, p, ally.name + " sent 5 arrows for defense");
  }
}
export function recordWorks(
  w: World,
  p: Player,
  owner: Player,
  s: { zone: string; x: number; y: number },
) {
  const actor = actorId(p);
  const beneficiary =
    actor !== founderKey(owner)
      ? founderKey(owner)
      : people(w)
          .filter(
            (n) =>
              n.id !== actor &&
              n.hp > 0 &&
              !n.room &&
              n.zone === s.zone &&
              Math.hypot(n.x - s.x, n.y - s.y) <= 210,
          )
          .sort(
            (a, b) =>
              Math.hypot(a.x - s.x, a.y - s.y) -
              Math.hypot(b.x - s.x, b.y - s.y),
          )[0]?.id;
  if (beneficiary) socialEvent(w, "build", actor, beneficiary, s);
  if (p !== owner)
    change(w, owner.id, p.id, "Completed a joint project", 5, 0, 0, -2);
}

export function vendorAdjustment(w: World, observer: string, buyer: Player) {
  const attitude = opinion(w, observer, actorId(buyer));
  if (attitude.trust <= -10 || attitude.fear >= 20) return 1;
  if (attitude.trust >= 15 && attitude.fear < 10) return -1;
  return 0;
}
export function restoreDiplomacy(w: World) {
  const d = (w.diplomacy ??= newDiplomacy());
  const fail = (): never => {
    throw Error("Invalid settlement diplomacy");
  };
  if (
    !Array.isArray(d.standings) ||
    !Array.isArray(d.treaties) ||
    !Array.isArray(d.cases)
  )
    fail();
  const keys = new Set<string>();
  function unique(key: string) {
    if (keys.has(key)) fail();
    keys.add(key);
  }
  const pair = (a: number, b: number) =>
    Number.isInteger(a) &&
    Number.isInteger(b) &&
    a !== b &&
    w.players[a] &&
    w.players[b];
  for (const s of d.standings) {
    if (
      !s ||
      !pair(s.town, s.other) ||
      !Number.isInteger(s.trust) ||
      Math.abs(s.trust) > 100 ||
      ![s.grievances, s.threat, s.reliance].every(
        (v) => Number.isInteger(v) && score(v) === v,
      ) ||
      !Array.isArray(s.reasons) ||
      s.reasons.length > 4 ||
      !s.reasons.every(
        (v) => typeof v === "string" && v.length <= 80 && !/[<>&"]/.test(v),
      )
    )
      fail();
    unique("s" + s.town + "/" + s.other);
  }
  for (const t of d.treaties) {
    if (
      !t ||
      !pair(t.from, t.to) ||
      !terms.includes(t.kind) ||
      typeof t.active !== "boolean" ||
      !Number.isSafeInteger(t.expires) ||
      t.expires < 0 ||
      t.expires > w.t + 900 ||
      (t.active ? t.expires !== 0 : !t.expires)
    )
      fail();
    unique(t.kind + Math.min(t.from, t.to) + "/" + Math.max(t.from, t.to));
  }
  for (const c of d.cases) {
    if (
      !c ||
      !pair(c.from, c.to) ||
      !Number.isSafeInteger(c.event) ||
      c.event <= 0 ||
      c.event >= w.social.next ||
      typeof c.accepted !== "boolean" ||
      typeof c.paid !== "boolean" ||
      ![10, 30].includes(c.severity)
    )
      fail();
    unique("c" + c.event);
  }
}
