import { civilianContact } from "./civilian-state.ts";
import { contactId } from "./social-identity.ts";
import { startEscort } from "./escort.ts";
import { housing, playerHome } from "./construction.ts";
import { mossReason } from "./tutorial.ts";
import { awardTown } from "./town.ts";
import { grantSpear } from "./armory.ts";
import { completeQuest } from "./quest-rewards.ts";
import { contacts, reed } from "./rooms.ts";
import {
  ensureResidents,
  homeOptions,
  nextSettler,
  supportsHome,
} from "./residents.ts";
import {
  dist,
  interactionReach,
  note,
  type Player,
  type World,
} from "./world.ts";
import { spend } from "./inventory.ts";

export const gate = { x: 344, y: 180 };
export const arrivalDelay = 600;
const stay = 2400,
  returnDelay = 1200;

function guardVacancy(p: Player) {
  return (
    !p.tutorial.legacy &&
    !!p.workers &&
    p.questHistory.patrol === undefined &&
    !p.residents.some((r) => r.id === p.tutorial.guardId)
  );
}
function fletcherVacancy(p: Player) {
  return (
    !p.tutorial.legacy &&
    !!p.workers &&
    p.questHistory.arrowDelivery !== undefined &&
    p.questHistory.fletcher === undefined &&
    !p.residents.some((r) => r.id === p.tutorial.fletcherId)
  );
}
export function gateOpen(p: Player) {
  if (p.bot) return false;
  if (p.tutorial.legacy || !p.workers) return true;
  if (guardVacancy(p)) return false;
  return p.tutorial.mossId >= 0 && p.questHistory.arrowDelivery !== undefined;
}
function candidate(p: Player) {
  const person = nextSettler(p);
  const fletcher = fletcherVacancy(p);
  return {
    ...person,
    ...civilianContact(p,"settler",{...gate,name:person.name}),
    preferred: fletcher ? ("fletcher" as const) : person.preferred,
    role: "Settler",
    bonus: !p.workers
      ? "Gathers supplies and helps build your town"
      : fletcher
        ? "Can make arrows at your workbench."
        : "Can gather, build or process supplies",
    until: p.workers ? p.arrival + stay : 0,
  };
}
export function visitor(p: Player, t: number) {
  if (
    !gateOpen(p) ||
    !p.arrival ||
    t < p.arrival ||
    (p.workers && t >= p.arrival + stay)
  )
    return;
  return candidate(p);
}

export function tickVisitors(w: World, p: Player) {
  if (p.bot || !p.arrival) return;
  // A casualty stays at the gate until aided or the role passes on.
  if (p.civilian?.contacts.settler?.hp===0 && p.arrival<=w.t) {
    p.arrival=w.t;
    return;
  }
  // Time spent learning a prerequisite never consumes a visitor's stay.
  if (!gateOpen(p)) {
    if (p.arrival <= w.t) p.arrival = w.t + 1;
    return;
  }
  if (p.workers && w.t >= p.arrival + stay) {
    p.arrival = w.t + returnDelay;
    if (p.zone === p.name)
      note(
        w,
        p,
        candidate(p).name + " left the gate and will return in a minute.",
      );
  } else if (p.arrival === w.t) {
    note(w, p, candidate(p).name + " is waiting at your east gate");
  }
}

export function metContact(p: Player, key: string) {
  const person = contacts.find((n) => n.kind === key);
  if (!person) return false;
  if (p.discoveries.includes(person.zone + ".meet" + key)) return true;
  // Old saves used one shared settler conversation flag. Once the old
  // exploration unlocked Reed, keep that lead visible at his new location.
  if (key === "reed")
    return (
      guardVacancy(p) &&
      "explore" in p.questHistory &&
      p.discoveries.includes("Outskirts.meetfarm")
    );
  return key === "farm" && p.discoveries.includes("Outskirts.meetfarm");
}

// A known contact stays visible if the town temporarily loses a requirement.
export function canMeet(p: Player, key: string) {
  if (key === "reed")
    return (
      guardVacancy(p) && ("forage" in p.questHistory || metContact(p, key))
    );
  if (metContact(p, key) || p.civilian?.contacts[key]?.hp===0) return true;
  switch (key) {
    case "flint":
      return true;
    case "farm":
      return p.tutorial.legacy || "patrol" in p.questHistory;
    case "forge":
      return p.specialists.includes("farm") || p.recruits.includes("farm");
    case "market":
      return p.residents.length >= 3;
    case "tower":
      return p.wallHP > 0 || p.buildings.some((b) => b.kind === "tower");
    default:
      return false;
  }
}

function requirement(
  label: string,
  picture: string,
  current: number,
  needed = 1,
  detail?: string,
) {
  return { label, picture, current, needed, detail, met: current >= needed };
}
export type InvitationCheck = ReturnType<typeof requirement>;

export function bedIcon(p: Player) {
  return playerHome(p)?.kind === "tent" ? "bedroll" : "house-0";
}
export function mossCheck(p: Player) {
  return requirement(
    mossReason(p) || "Open beds",
    bedIcon(p),
    Math.max(0, housing(p) - p.residents.length),
  );
}

// Conversations already record discoveries in campaign and playtest saves.
export function pendingInvitations(p: Player, t: number) {
  const pending: {
    name: string;
    role: string;
    kind: string;
    zone: string;
    sprite: string;
    checks: ReturnType<typeof invitation>["checks"];
  }[] = contacts
    .filter(
      (n) =>
        metContact(p, n.kind) &&
        (n.kind !== "reed" || canMeet(p, "reed")) &&
        !p.specialists.includes(n.kind) &&
        !p.recruits.includes(n.kind),
    )
    .map((n) => ({ ...n, ...civilianContact(p,n.kind,n), checks: invitation(p, t, n.kind).checks }));
  if (
    p.discoveries.includes(p.name + ".moss") &&
    p.rescue.phase === "saved" &&
    p.tutorial.mossId < 0
  )
    pending.push({
      name: p.civilian?.contacts.moss?.name ?? "Moss",
      kind: "moss",
      role: "Archer",
      zone: "Home camp",
      sprite: "npc8",
      checks: [mossCheck(p)],
    });
  const guest = visitor(p, t);
  if (guest && p.discoveries.includes(p.name + ".visitor." + guest.name)) {
    const offer = invitation(p, t, "settler");
    pending.push({
      name: offer.name,
      kind: "visitor-" + encodeURIComponent(guest.name),
      role: "Settler",
      zone: "East gate",
      sprite: offer.sprite,
      checks: offer.checks,
    });
  }
  return pending;
}

function foodGift(p: Player, key: string) {
  if (key === "reed") return 10;
  return key !== "settler" ? 6 : p.workers ? 10 : 3;
}

// The same checklist drives the invitation card and the simulation. Presence
// is checked separately so players can plan for a recruit from anywhere.
export function invitation(p: Player, t: number, key: string) {
  const specialist = contacts.find((n) => n.kind === key);
  const person = specialist ? { ...specialist, ...civilianContact(p,key,specialist), until: 0 } : candidate(p);
  const checks: InvitationCheck[] = [];
  if (
    specialist &&
    key !== "reed" &&
    key !== "farm" &&
    key !== "flint" &&
    !p.tutorial.legacy
  )
    checks.push(
      requirement(
        "Assign a fletcher",
        "kit-fletcherKnife",
        Number(p.questHistory.fletcher !== undefined),
      ),
    );
  // The player's bed is already reserved by homeOptions. A hearth must
  // share the cottage with the vacancy; never count beds in other homes.
  const firstBedroll =
    p.campaign &&
    key === "settler" &&
    !p.workers &&
    p.questHistory.bedroll === undefined;
  const beds = firstBedroll
    ? 0
    : homeOptions(p).reduce(
        (sum, h) => sum + (supportsHome(key, h) ? h.free : 0),
        0,
      );
  const cottage = key === "forge" || key === "market";
  const bedLabel =
    key === "forge"
      ? "Free cottage bed with a hearth"
      : cottage
        ? "Free cottage bed"
        : key === "settler" &&
            p.campaign &&
            !p.workers &&
            !beds &&
            p.buildings.some((b) => b.kind === "tent")
          ? "Place a second bedroll in your tent"
          : "Open beds";
  checks.push(
    requirement(
      bedLabel,
      cottage ? "house-0" : bedIcon(p),
      beds,
      1,
      key === "forge" ? "house-1" : undefined,
    ),
  );
  checks.push(
    requirement(
      specialist ? "Food in pack" : "Food in pack or storage",
      "mushroom",
      p.food + (specialist ? 0 : p.storage.food),
      foodGift(p, key),
    ),
  );
  switch (key) {
    case "reed":
    case "settler":
      if (p.workers) checks.push(requirement("Gold", "gold", p.gold, 15));
      break;
    case "farm":
      checks.push(
        requirement(
          "Farm built",
          "farm",
          p.buildings.filter((b) => b.kind === "farm").length,
        ),
      );
      break;
    case "forge":
      checks.push(
        requirement(
          "Pip lives in town",
          "npc0",
          Number(p.residents.some((r) => r.specialty === "farm")),
        ),
      );
      break;
    case "market":
      checks.push(requirement("Residents", "hero0", p.residents.length, 3));
      break;
    case "tower":
      checks.push(
        requirement(
          "Working wall or watchtower",
          "tower",
          Number(p.wallHP > 0) +
            p.buildings.filter((b) => b.kind === "tower").length,
          1,
          "wall",
        ),
      );
      break;
  }
  const unavailable = specialist
    ? (key === "reed" && !guardVacancy(p)) ||
      p.specialists.includes(key) ||
      p.recruits.includes(key)
      ? "Already a resident"
      : ""
    : key !== "settler" || !visitor(p, t)
      ? "No visitor at the gate"
      : "";
  return {
    ...person,
    checks,
    reason: unavailable || (!person.hp ? "Bring one meal to revive" : "") || checks.find((c) => !c.met)?.label || "",
  };
}

export function invite(w: World, p: Player, key: string) {
  const settler = key === "settler";
  const base = settler ? {...gate,zone:p.name,name:candidate(p).name} : contacts.find(n=>n.kind===key);
  const at = base && {...base,...civilianContact(p,key,base)};
  if (
    !at ||
    p.zone !== at.zone ||
    dist(p, at) >= interactionReach ||
    (!settler && !canMeet(p, key))
  )
    return note(w, p, "Meet this visitor in person");
  ensureResidents(p);
  const offer = invitation(p, w.t, key);
  if (offer.reason) return note(w, p, offer.reason);
  const food = foodGift(p, key);
  const guard = key === "reed";
  const fletcher = settler && fletcherVacancy(p);
  const id = p.nextResident;
  const identity=contactId(p,key);
  if (settler || guard) {
    if (!spend(p, { food })) return;
    if (p.workers) p.gold -= 15;
    p.xp += p.workers ? 5 : 8;
    if (!p.workers) completeQuest(w, p, "fern");
    p.workers++;
    p.arrival = w.t + arrivalDelay;
  } else {
    p.food -= food;
    p.recruits.push(key);
    if (key === "flint") completeQuest(w, p, "flint");
    if (key === "farm" || key === "forge")
      completeQuest(w, p, key === "farm" ? "pip" : "ember");
    p.xp += 10;
  }
  ensureResidents(p);
  const recruit=p.residents.find(r=>r.id===id)!;
  recruit.personId=identity;
  recruit.name=at.name;
  recruit.hp=at.hp;
  if(settler && p.workers===1)p.civilian.fern=id;
  delete p.civilian.contacts[key];
  if (guard || fletcher) {
    const r = p.residents.find((a) => a.id === id)!;
    if (guard) {
      r.sprite = reed.sprite;
      p.tutorial.guardId = id;
      r.preferred = "guard";
      grantSpear(p, r);
      completeQuest(w, p, "reed");
    } else {
      p.tutorial.fletcherId = id;
      r.preferred = "fletcher";
    }
  }
  startEscort(
    p.residents.find((r) => r.id === id)!,
    at.zone,
    at,
  );
  awardTown(p, "recruit");
  p.interaction = "";
  if (settler && p.job) completeQuest(w, p, "job");
}
