import {
  actorId,
  person,
  inReach,
  residentId,
  people,
  type Person,
} from "./social-identity.ts";
import { socialEvent, opinion, gossip, descriptions, tell } from "./social.ts";
import { dayTicks } from "./clock.ts";
import {
  dist,
  note,
  type World,
  type Player,
  type Command,
  type Mob,
} from "./world.ts";
import { roomFor } from "./inventory.ts";

export function cooperation(w: World, who: string, actor: string) {
  const view = opinion(w, who, actor);
  if (view.fear >= 42) return "I don’t feel safe with you.";
  if (view.trust <= -16) return "I can’t trust you with that right now.";
  return "";
}
export function aidReason(w: World, p: Player, t: Person) {
  const block = cooperation(w, t.id, actorId(p));
  if (block) return block;
  const o = opinion(w, t.id, actorId(p));
  if (o.trust < 15 && o.affection < 22 && o.respect < 25)
    return "I’d like to know you better first.";
  if (
    !t.resident?.personal?.some((x) => x?.id === "food") ||
    t.resident.hunger <= 40
  )
    return "I can’t spare a meal.";
  return roomFor(p, "food") ? "" : "Make room in your pack";
}
export function witnessedDefense(w: World, p: Player, m: Mob, id?: number) {
  const defender = p.residents.find((r) => r.id === id);
  const protector = defender
    ? residentId(p, defender)
    : id === undefined
      ? actorId(p)
      : "f:" + p.id;
  const target = people(w)
    .filter(
      (n) =>
        n.id !== protector && n.zone === m.zone && n.hp > 0 && dist(n, m) < 140,
    )
    .sort((a, b) => dist(a, m) - dist(b, m))[0];
  if (target) socialEvent(w, "defend", protector, target.id, m);
}
export function socialCommand(w: World, p: Player, c: Command) {
  const id = c.key ?? "",
    op = c.op;
  const actor = actorId(p);
  if (op === "partyJoin") {
    const r = p.residents.find((r) => r.id === c.i);
    if (r) {
      const why = cooperation(w, residentId(p, r), actor);
      if (why) {
        note(w, p, r.name + " · " + why);
        return true;
      }
    }
    return false;
  }
  if (
    ![
      "socialChat",
      "socialNews",
      "socialTell",
      "socialGift",
      "socialAid",
      "socialPromise",
      "socialRepay",
      "socialAtone",
    ].includes(op)
  )
    return false;
  const t = person(w, id);
  const say = (msg: string) => {
    note(w, p, msg);
    return true;
  };
  if (!t || t.id === actor || !inReach(p, t) || !t.hp || p.dead || p.sleepUntil)
    return say("Meet this person in reach while they’re awake.");
  if (t.contact && t.town >= 0 && t.town !== p.id) return true;
  const target = t.resident;
  const refusal = cooperation(w, id, actor);
  if (op === "socialNews" || op === "socialTell") {
    if (refusal && op === "socialNews") return say(refusal);
    const received =
      op === "socialNews"
        ? gossip(w, id, actor)
        : tell(w, c.i ?? -1, actor, id);
    if (!received)
      return say(
        op === "socialNews"
          ? "No new stories to share."
          : "That account is already known or too uncertain.",
      );
    const e = w.social.events.find(
      (e) => e.id === (op === "socialNews" ? received : c.i),
    );
    return say(
      op === "socialNews" && e
        ? t.name +
            " · " +
            e.actorName +
            " " +
            descriptions[e.kind] +
            " " +
            e.targetName
        : "Shared your account with " + t.name,
    );
  }
  const promise = w.social.promises.find((task) => task.actor === actor);
  if (op === "socialPromise") {
    if (promise) return say("Keep your current promise first.");
    if (t.controlled) return say("Make promises to an independent resident.");
    const last = w.social.ties[id + "|" + actor]?.last.promise;
    if (last !== undefined && w.t - last < dayTicks / 4)
      return say("You just kept a promise to " + t.name + ".");
    w.social.promises.push({ actor, target: id, due: w.t + dayTicks });
    return say("Promised " + t.name + " one meal within a day.");
  }
  if (op === "socialChat") {
    if (refusal) return say(t.name + " · " + refusal);
    const fresh = socialEvent(w, "chat", actor, id, p, []);
    return say(
      t.name +
        (fresh ? " · Good to see you." : " · We’ve already spoken recently."),
    );
  }
  if (op === "socialAid") {
    const why = aidReason(w, p, t);
    if (why || !target || t.controlled || t.town !== p.id)
      return say(why || "Ask a member of your own town.");
    const slots = target.personal!,
      i = slots.findIndex((item) => item?.id === "food");
    if (!--slots[i]!.amount) slots[i] = null;
    if (target.companion?.gathered?.food && !--target.companion.gathered.food)
      delete target.companion.gathered.food;
    p.food++;
    socialEvent(w, "help", id, actor, t);
    return say(t.name + " shared a meal.");
  }
  const repay = op === "socialRepay",
    amends = op === "socialAtone";
  if (repay && (!promise || promise.target !== id || promise.due <= w.t))
    return say("No outstanding promise to this person.");
  const view = opinion(w, id, actor);
  if (amends && view.trust >= 0 && !view.fear && view.affection >= 0)
    return say("No grievance to resolve.");
  if (t.controlled) return say("Use settlement trade with another leader.");
  const price = amends ? 2 : 1;
  if (p.food < price)
    return say("Carry " + price + (price === 1 ? " meal." : " meals."));
  const event = socialEvent(
    w,
    repay
      ? "promise"
      : amends
        ? "repair"
        : target && target.hunger < 40
          ? "help"
          : "gift",
    actor,
    id,
    p,
  );
  if (!event && !repay) return say("Give it some time before offering more.");
  p.food -= price;
  if (target) {
    target.hunger = 100;
    target.hungerTicks = 0;
  }
  if (repay) w.social.promises = w.social.promises.filter((t) => t !== promise);
  return say(
    t.name +
      (repay
        ? " · Promise kept"
        : amends
          ? " · Restitution accepted"
          : " · Thank you for the meal."),
  );
}
