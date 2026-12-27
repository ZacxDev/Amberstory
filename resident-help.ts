import {arrowKeys} from "./workshop-parts.ts";
import { needsCraftHammer, residentOrder } from "./industry.ts";
import { flintAssigned } from "./mining.ts";
import {
  weaponType,
  issueReason,
  toolType,
  hammerProblem,
  readyHammer,
} from "./armory.ts";
import { supplied, unlock, needed, remaining } from "./construction.ts";
import type { Tool } from "./equipment.ts";
import { storageBlocked } from "./icons.ts";
import type { Job, Resident } from "./residents.ts";
import { containers } from "./storage.ts";
import { materials } from "./inventory.ts";
import { nearResident, personalSlots } from "./exchanges.ts";
import { repairCost } from "./night-damage.ts";
import { workerTool } from "./tools.ts";
import { plans, type Kind, type Player } from "./world.ts";

export type ResidentGuide = {
  label: string;
  picture: string;
  action: string;
  plan?: Kind;
  tool?: Tool;
};

function storageGuide(p: Player): ResidentGuide | undefined {
  if (p.zone !== p.name) {
    const room = p.buildings.find(
      (b) => p.zone === p.name + "/" + b.kind && b.uid === p.roomId,
    );
    if (room?.placed && room.kind === "storehouse")
      return {
        label: "Craft shelf",
        picture: "storehouse-0",
        action: "furniture:0",
      };
    if (room?.placed && room.kind === "house")
      return {
        label: "Craft chest",
        picture: "house-2",
        action: "furniture:2",
      };
    return;
  }
  const storagePlans = ["crate", "storehouse", "tent"] as const;
  for (const kind of storagePlans) {
    const project = p.projects.find((j) => j.kind === kind);
    if (project)
      return {
        label: "Finish " + plans[kind][0].toLowerCase(),
        picture: kind,
        action: supplied(project)
          ? "help:" + project.uid
          : "supply::" + project.uid,
      };
  }
  if (p.buildings.length + p.projects.filter((j) => !j.upgrade).length >= 24)
    return;
  const plan = storagePlans.find((k) => !unlock(p, k));
  if (plan)
    return {
      label: "Build " + plans[plan][0].toLowerCase(),
      picture: plan,
      action: "place:" + plan,
      plan,
    };
}

export function spareHammer(p: Player, r: Resident) {
  return p.bag.findIndex((s) => s?.id === "hammer" && !hammerProblem(r, s));
}
export function buildBlocker(p: Player, r: Resident) {
  if (r.specialty || !(r.job === "build" || r.priorities?.includes("build")))
    return "";
  if (!readyHammer(p, r)) return "Needs hammer";
  if (p.buildings.some(b => b.raidDamage && repairCost(b).wood <= p.storage.wood)) return "";
  if (!p.projects.length) return "No project";
  if (
    !p.projects.some(
      (j) =>
        supplied(j) ||
        materials.some((k) => needed(j, k) > 0 && p.storage[k] > 0),
    )
  )
    return "Needs supplies";
  return "";
}
export function visibleStatus(p: Player, r: Resident) {
  if (r.deliveryBlocked && r.cargo && r.status !== storageBlocked)
    return r.status + " · " + storageBlocked;
  const issue = buildBlocker(p, r);
  if (
    !issue ||
    issue === "No project" ||
    r.escort ||
    r.status === storageBlocked ||
    r.status === issue
  )
    return r.status;
  return r.job === "idle" || r.status === "Needs project"
    ? issue
    : r.status + " · " + issue;
}
type Help = {
  title: string;
  message: string;
  picture: string;
  guide?: ResidentGuide;
  storage?: boolean;
  equipment?: boolean;
  handoff?: boolean;
  walk?: boolean;
  next?: [string, string];
};
export function residentHelp(p: Player, r: Resident): Help | undefined {
  if (
    r.status === storageBlocked ||
    r.status === "Storage full" ||
    (r.deliveryBlocked && r.cargo)
  ) {
    const building =
      r.job === "build" && ["Building", "To work"].includes(r.status);
    const guide = building ? undefined : storageGuide(p);
    const hasStorage = containers(p).some((c) => c.capacity > 0);
    const cargo = r.cargo ? r.cargo.kind + " × " + r.cargo.amount : "supplies";
    const fix = hasStorage
      ? "Take a whole stack from town storage" +
        (guide ? " or add a container" : "") +
        "."
      : guide
        ? "Add a storage container."
        : "Return to your clearing to add storage.";
    return {
      title: storageBlocked,
      message: building
        ? `${r.name} can keep building while holding ${cargo}. Free a storage slot to resume delivery.`
        : `${r.name} can’t deliver ${cargo}. ${fix} Delivery resumes automatically.`,
      picture: "crate",
      guide,
      storage: hasStorage,
    };
  }
  if (r.specialty === "flint" && flintAssigned(p, r)) {
    if (r.status.endsWith(" in town storage") || r.status === "Wood held in reserve")
      return {
        title: "Workshop supplies",
        picture: "crate",
        message: "Move the missing supplies from your pack into town storage to resume the order.",
        storage: true,
      };
    if (r.status === "Add fuel or enable automatic fueling")
      return {
        title: "Furnace needs fuel",
        picture: "charcoal",
        message: "Add wood or charcoal at the furnace, or enable automatic fueling for Flint.",
        next: ["townPage:buildings", "View buildings"],
      };
  }
  const repair = r.job === "repair" || r.priorities?.includes("repair");
  const blocker = repair && !readyHammer(p,r) ? "Needs hammer" : buildBlocker(p, r) || craftBlocker(p, r);
  if (blocker === "Needs hammer" && !r.escort) {
    const base = { title: blocker, picture: "avatar-hammer" };
    const reason = [
      ...(r.personal ?? []),
      r.priorityTool,
      r.kit.tool,
      ...p.bag,
      ...p.gearChest,
    ].find((s) => s?.id === "hammer");
    const hint = reason ? hammerProblem(r, reason) : "";
    if (spareHammer(p, r) >= 0) {
      if ((r.personal ?? []).filter(Boolean).length >= personalSlots)
        return {
          ...base,
          message:
            "Free a slot in " + r.name + "’s inventory to give a hammer.",
          next: ["residentTab:inventory", "Open inventory"],
        };
      const nearby = nearResident(p, r);
      return {
        ...base,
        handoff: nearby,
        walk: !nearby && p.zone === p.name,
        next: p.zone !== p.name ? ["guideHome", "Show walking route"] : undefined,
        message:
          (nearby ? "Give the spare hammer in your pack to " : "Meet ") +
          r.name +
          (nearby ? "." : " in your clearing to give the spare hammer.") +
          " It stays in their inventory between jobs.",
      };
    }
    const stock = p.gearChest.find(
      (s) => s.id === "hammer" && !hammerProblem(r, s),
    );
    if (stock && !issueReason(r, stock))
      return {
        ...base,
        equipment: true,
        message:
          "Issue a hammer from town stock in Equipment, or turn on Auto-issue.",
      };
    const crafting = p.craft?.id === "hammer";
    return {
      ...base,
      message:
        (hint ? hint + ". " : "") +
        (stock ? "The tool slot is locked. " : "") +
        (crafting
          ? "Finish crafting the hammer, then bring it to " + r.name + "."
          : "Craft a spare hammer and give it to " +
            r.name +
            " nearby. A hammer in town stock can also be borrowed with Auto-issue on."),
      guide: crafting
        ? undefined
        : {
            label: "Craft hammer",
            tool: "hammer",
            picture: base.picture,
            action: "craftTool:hammer",
          },
    };
  }
  if (blocker === "Needs supplies" && p.projects.length) {
    const project = p.projects[0];
    return {
      title: blocker,
      picture: "crate",
      next: ["build", "Open Build"],
      message:
        plans[project.kind][0] +
        " needs " +
        remaining(project) +
        ". Deliver supplies to the site or put them in town storage.",
      storage: true,
    };
  }
  const tool = workerTool(r.job, p);
  if (!tool || toolType(r) === tool) return;
  const picture = "avatar-" + tool;
  const stocked = p.gearChest.some(
    (item) => item.id === tool && !issueReason(r, item),
  );
  const spare = p.bag.some(
    (s) => s?.id === tool && s.tool?.hp,
  );
  const storeTool = p.campaign
    ? "Open town storage and drag the spare into an empty slot."
    : "Open the equipment chest and select the spare in your pack.";
  const guide: ResidentGuide = {
    label: "Craft " + tool,
    picture,
    action: "craftTool:" + tool,
    tool,
  };
  return {
    title: "Needs " + tool,
    message: stocked
      ? "Open Equipment and issue the " + tool + " from town stock."
      : (spare ? "You have a spare. " : "Craft a spare for " + r.name + ". ") +
        storeTool,
    picture,
    guide: stocked || spare ? undefined : guide,
    storage: spare && !stocked && p.campaign,
    equipment: stocked,
  };
}

// Show blockers for skipped priorities as well as the current activity.
// Optional production boosts (basket, sickle) never prevent a job.
function craftBlocker(p:Player, r:Resident){
  if (r.specialty || !(r.job==="craft" || r.priorities?.includes("craft")) || readyHammer(p,r)) return "";
  const orders = p.buildings.flatMap(b=>residentOrder(p,b,-1) ?? []);
  return orders.length && orders.every(needsCraftHammer) ? "Needs hammer" : "";
}
export function priorityBlocker(p: Player, r: Resident, job: Job) {
  if (job === "repair") {
    if (!readyHammer(p,r)) return "Needs hammer";
    const repairs = p.buildings.filter(b => b.raidDamage);
    if (!repairs.length) return "Waiting for repairs";
    return repairs.some(b => p.storage.wood >= repairCost(b).wood) ? "" : "Needs stored wood";
  }
  if (job === "craft") return craftBlocker(p,r);
  if (job === "build") return buildBlocker(p, r);
  const candidate = { ...r, job },
    tool = workerTool(job, p);
  if (
    tool &&
    toolType(candidate) !== tool &&
    !(
      p.autoIssue &&
      p.gearChest.some(
        (s) =>
          s.id === tool &&
          !issueReason(
            { ...candidate, kitLocks: { ...candidate.kitLocks, tool: false } },
            s,
          ),
      )
    )
  )
    return "Needs " + tool;
  if (job === r.job && /^(Needs |No |Out of |Storage full)/.test(r.status))
    return r.status;
  if (job === "guard" || job === "archer") {
    const armed =
      weaponType(candidate) ||
      (p.autoIssue &&
        [...p.armory, ...p.gearChest].some(
          (a) =>
            (job === "archer"
              ? ["bow", "reinforcedBow"]
              : ["spear", "woodenSpear", "ironSpear"]
            ).includes(a.id) && !issueReason(candidate, a),
        ));
    if (!armed) return job === "archer" ? "Needs bow" : "Needs spear";
    if (
      job === "archer" &&
      !r.quiver &&
      !p.arrows &&
      !weaponType(candidate, true)
    )
      return "Out of arrows";
  }
  if (
    (job === "fiber" || job === "plank" || job === "fletcher") &&
    !p.buildings.some((b) => b.kind === "bench")
  )
    return "Needs bench";
  if (
    job === "farm" &&
    !p.buildings.some(
      (b) =>
        b.kind === "farm" && (!b.placed || b.placed.some((f) => f.index === 2)),
    )
  )
    return "Needs Produce";
  if (
    job === "plank" &&
    (!p.buildings.some((b) => b.kind === "bench") || p.storage.wood < 4)
  )
    return "Needs bench & wood";
  if (
    job === "leather" &&
    !p.storage.hide &&
    !p.buildings.some((b) => b.kind === "rack" && b.batch)
  )
    return "Needs rack & hides";
  if (
    job === "fletcher" &&
    p.arrows < p.arrowTarget &&
    arrowKeys.some(k=>!p.storage[k])
  )
    return "Needs arrow parts";
  return "";
}
export function residentAlerts(p: Player, r: Resident) {
  const list: Help[] = [];
  const add = (help?: Help) => {
    if (help && !list.some((a) => a.title === help.title)) list.push(help);
  };
  const action = (
    title: string,
    picture: string,
    message: string,
    op: string,
    label: string,
  ) => add({ title, picture, message, next: [op, label] });
  if (r.escort) {
    if (!r.hp)
      action(
        "Needs revival",
        "mushroom",
        "Reach " + r.name + " with one food in your pack.",
        "escort:" + r.id,
        "Find " + r.name,
      );
    return list;
  }
  add(residentHelp(p, r));
  const jobs = r.priorities ?? [r.job];
  for (const job of jobs) {
    const why = priorityBlocker(p, r, job);
    if (!why) continue;
    if (why === "Needs hammer" || why === "Needs supplies") {
      add(
        residentHelp(p, {
          ...r,
          deliveryBlocked: undefined,
          status: "Assigned",
        }),
      );
      continue;
    }
    if (why === "Needs axe" || why === "Needs pickaxe") {
      add(
        residentHelp(p, {
          ...r,
          job,
          priorities: undefined,
          deliveryBlocked: undefined,
          status: "Assigned",
        }),
      );
      continue;
    }
    switch (why) {
      case "Storage full":
      case storageBlocked:
        break;
      case "Needs light fuel":
        action(why,"oil","Store wood for fires and wall torches or press oil for lamps and beacons.","lighting","Open Lighting");
        break;
      case "No project":
      case "Needs project":
        action(
          why,
          "foundation",
          "Place a plan so the builder has a site to work on.",
          "build",
          "Choose plan",
        );
        break;
      case "Needs bench":
      case "Needs workplace":
        action(
          why,
          job === "leather" ? "rack" : job === "farm" ? "farm" : "bench",
          "Restore the workplace for this job or choose another activity.",
          "build",
          "Open Build",
        );
        break;
      case "Needs bench & wood":
      case "Needs rack & hides":
      case "Needs arrow parts": {
        const station = job === "leather" ? "rack" : "bench",
          built = p.buildings.some((b) => b.kind === station);
        const text =
          job === "leather"
            ? "Stock hides and leave a tanning rack free."
            : job === "plank"
              ? "Store four wood for each batch of planks."
              : "Store shafts, flint arrowheads, fletching, fiber and pine resin for each batch.";
        add({
          title: why,
          picture:
            job === "leather" ? "hide" : job === "plank" ? "logs" : "fiber",
          message: text,
          storage: true,
          next: !built ? ["build", "Open Build"] : undefined,
        });
        break;
      }
      case "Needs Produce":
      case "No farm place":
        action(
          why,
          "farm",
          "Each farmer needs a place on a farm furnished with Produce. Enter the farm to furnish it.",
          "build",
          "Open Build",
        );
        break;
      case "Needs spear":
      case "Needs bow":
        add({
          title: why,
          picture: why === "Needs bow" ? "kit-bow" : "kit-woodenSpear",
          message: "Order a weapon in the Armory or issue one from town stock.",
          equipment: true,
          next: ["townPage:armory", "Open Armory"],
        });
        break;
      case "Out of arrows":
        add({
          title: why,
          picture: "kit-arrows",
          message:
            "Make arrows and deliver them to town storage, or assign a Fletcher.",
          storage: true,
          next: ["arrowRecipe", "Craft arrows"],
        });
        break;
      default:
        if (why.startsWith("No "))
          action(
            why,
            "tree",
            "Nearby deposits may be depleted, blocked or unsafe. Assign a fallback while they recover.",
            "residentTab:activities",
            "Activities",
          );
    }
  }
  if (r.wounded)
    action(
      "Wounded",
      "mushroom",
      "Recovery takes time. Keep food in storage and a bed available.",
      "townPage:storage",
      "View storage",
    );
  if (r.hunger <= 25)
    action(
      "Hungry",
      "mushroom",
      "Put food in town storage so the next meal can be served.",
      "townPage:storage",
      "View storage",
    );
  if (r.need?.includes("shelter"))
    action(
      "Needs shelter",
      "bedroll",
      "Assign a free bed or furnish another home.",
      "homes:" + r.id,
      "Change home",
    );
  if (r.need?.includes("safety"))
    action(
      "Needs safety",
      "tower",
      "Build a wall or tower to protect residents during raids.",
      "build",
      "Open Build",
    );
  return list;
}
