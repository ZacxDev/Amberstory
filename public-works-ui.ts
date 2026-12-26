import { agreed } from "./diplomacy";
import type { World, Player } from "./world";
import { dist, interactionReach } from "./world";
import { materialArt, materialName, roomFor } from "./inventory";
import { art } from "./icons";
import { pathLink } from "./path-ui";
import {
  publicKinds,
  publicStages,
  publicAsset,
  publicTitle,
  publicSupplied,
  publicProgress,
  sharedWork,
  storeMaterials,
  shedCapacity,
  isRegion,
  type PublicSite,
  type PublicKind,
  type PublicCost,
} from "./public-works";
import "./public-works.css";

const purposes: Record<PublicKind, string> = {
  camp: "Rest here with one meal",
  storage: "Store up to 120 supplies",
  workshop: "Cut timber into planks",
  stall: "Trade with passing customers",
  guard: "Station a guard here",
  lamp: "Light the trail for everyone",
  bridge: "Open the southern road to Willowfen",
};
function bill(cost: PublicCost, paid: PublicCost = {}) {
  return Object.entries(cost)
    .map(([id, n]) => {
      const k = id as keyof PublicCost;
      return `<span aria-label="${materialName(k)} · ${paid[k] ?? 0} of ${n}" data-tip="${materialName(k)}">${art(materialArt[k])}${paid[k] === undefined ? n : paid[k] + "/" + n}</span>`;
    })
    .join("");
}
export function publicPlans(w: World, p: Player) {
  if (!isRegion(p.zone) && p.zone !== p.name) return "";
  const plans = publicKinds.filter(
    (kind) =>
      kind !== "bridge" ||
      (p.zone === "Crossroads" &&
        !w.publicWorks.sites.some((s) => s.kind === "bridge")),
  );
  const plan = (kind: PublicKind) => {
    const cost: PublicCost = {};
    for (const stage of publicStages[kind])
      for (const id of Object.keys(stage.cost) as (keyof PublicCost)[])
        cost[id] = (cost[id] ?? 0) + stage.cost[id]!;
    return `<button data-op="publicPlan:${kind}" aria-label="Plan ${publicTitle[kind]}">
      ${art(publicAsset[kind])}<strong>${publicTitle[kind]}</strong>
      <small>${purposes[kind]}</small>
      <div class="public-cost">${bill(cost)}</div></button>`;
  };
  const group = (shared: boolean) =>
    `<h3>${shared ? "Community projects" : "Your buildings"}</h3><div class="regional-plans">${plans
      .filter((k) => sharedWork(k) === shared)
      .map(plan)
      .join("")}</div>`;
  const current = w.publicWorks.sites.filter(
    (s) =>
      s.zone === p.zone && !s.built && (s.owner === p.id || sharedWork(s.kind) || agreed(w,p.id,s.owner,"works")),
  );
  return `<div class="public-catalog">
    ${current
      .map(
        (
          s,
        ) => `<p><b>${publicTitle[s.kind]}</b> · ${s.rubble ? "Rebuild · " : ""}${publicStages[s.kind][s.stage].name} · ${Math.floor(100 * publicProgress(s))}%
     <span class="public-cost">${bill(publicStages[s.kind][s.stage].cost, s.paid)}</span><button data-op="inspectPublic::${s.id}">${dist(p,s)<=interactionReach?"Inspect":"Walk to site"}</button></p>`,
      )
      .join("")}
    ${group(false)}${group(true)}
    <p>Anyone can supply or hammer a community project. Use carried supplies. Shared roads and structures cannot be removed.</p>
    ${isRegion(p.zone) ? pathLink() : ""}</div>`;
}
function supplies(s: PublicSite, p: Player) {
  const used = Object.values(s.stock).reduce((a, b) => a + b, 0);
  return (
    `<h3>Stored · ${used}/${shedCapacity}</h3>` +
      storeMaterials
        .map((k) => {
          const pack = p.bag
            .filter((item) => item?.id === k)
            .reduce((total, item) => total + item!.amount, 0);
          const stock = s.stock[k] ?? 0;
          if (!stock && !pack) return "";
          return `<div class="public-supply">${art(materialArt[k])}<b>${materialName(k)}</b>
      <button data-op="publicStore:${k}:${s.id}" ${!pack || used >= shedCapacity ? "disabled" : ""}>Store · ${pack}</button>
      <button data-op="publicTake:${k}:${s.id}" ${!stock || !roomFor(p, k) ? "disabled" : ""}>Take · ${stock}</button></div>`;
        })
        .join("") || "<p>Bring materials here to store them.</p>"
  );
}
export function publicPanel(w: World, p: Player, id: number) {
  const s = w.publicWorks.sites.find((s) => s.id === id && s.zone === p.zone);
  if (!s || dist(p, s) > interactionReach)
    return "<p>Move closer to the site.</p>";
  const mine = s.owner === p.id;
  const action = (op: string, label: string, why = "") =>
    `<button data-op="${op}::${id}" ${why ? 'disabled data-tip="' + why + '"' : ""}>${label}</button>`;
  const shared = sharedWork(s.kind);
  const help=mine || shared || agreed(w,p.id,s.owner,"works");
  const title = `<div class="public-heading">${art(publicAsset[s.kind])}<div><h3>${publicTitle[s.kind]}</h3>${shared ? "Community project" : w.players[s.owner].name} · ${s.built ? s.hp + "/" + s.maxHP + " HP" : s.rubble ? "Rebuilding" : "Under construction"}</div></div>`;
  if (!s.built) {
    const step = publicStages[s.kind][s.stage];
    return (
      title +
      `<p>${step.name} · ${Math.floor(100 * publicProgress(s))}%</p><div class="public-cost">${bill(step.cost, s.paid)}</div>` +
      (help
        ? action(
            "publicWork",
            publicSupplied(s) ? "Hammer" : "Deliver from pack",
          )
        : "") +
      (mine && !shared && !s.rubble && !s.stage && !Object.keys(s.paid).length
        ? action("publicCancel", "Remove empty plan")
        : "")
    );
  }
  let body = "";
  if (s.kind === "stall") {
    body += `<button data-op="openCommerce:${id}">${mine ? "Manage stall" : "Shop"}</button>`;
    if (mine) body += action("publicMerchant", "Assign merchant");
  }
  if (mine || agreed(w,p.id,s.owner,"access")) {
    if (mine && s.kind === "storage") body += supplies(s, p);
    if (s.kind === "workshop")
      body += action(
        "publicUse",
        "Cut 4 wood into 2 planks",
        p.wood < 4
          ? "Carry four wood"
          : roomFor(p, "plank") < 2
            ? "Make room in the pack"
            : p.cool > w.t
              ? "Working"
              : "",
      );
    if (s.kind === "camp")
      body += action(
        "publicUse",
        "Rest · 1 food for 25 rest",
        !p.food
          ? "Carry one meal"
          : p.rest >= 100
            ? "Already rested"
            : p.cool > w.t
              ? "Resting"
              : "",
      );
  }
  if (help && s.hp < s.maxHP)
    body += action(
      "publicRepair",
      "Repair · 1 wood per 10 HP",
      !p.wood
        ? "Carry wood"
        : !p.toolCondition.hammer?.hp
          ? "Equip a working hammer"
          : "",
    );
  body += action("publicStaff", "Assign guard");
  return title + `<p>${purposes[s.kind]}</p>` + body;
}
