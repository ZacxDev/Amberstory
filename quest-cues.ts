import { gearLesson, lessonTier, qualifies, waitingGear } from "./gear-lesson";
import { smithRecipes } from "./smith-patterns";
import { art } from "./icons";
import { roomArt } from "./rooms";
import type { objective } from "./journal";
import type { Player, World } from "./world";
import { awaitingPickup } from "./craft-site";
import { available } from "./inventory";
import { furnitureCost, furnishReason, roomSite } from "./construction";
import "./quest-cues.css";

type Goal = ReturnType<typeof objective>;

// Each badge reuses the same painted sprite as its target. It never captures
// a click or becomes part of a control's accessible name.
export function questCue(sprite: string) {
  return `<span class="quest-cue" aria-hidden="true">${art(roomArt(sprite))}</span>`;
}

export function nextFurniture(w: World, p: Player, q: Goal) {
  if (q.action !== "build" || !p.zone.startsWith(p.name + "/")) return;
  const room = roomSite(w, p);
  if (!room?.placed) return;
  const index =
    room.kind === "tent" && q.reward === "bedroll"
      ? 0
      : room.kind === "house" && q.reward === "bed"
        ? 0
        : room.kind === "house" && q.reward === "hearth"
          ? 1
          : room.kind === "farm" && q.reward === "produce"
            ? 2
            : undefined;
  if (index === undefined || furnishReason(p, room, index)) return;
  const cost = furnitureCost(room.kind, index);
  if (
    (Object.keys(cost) as (keyof typeof cost)[]).some(
      (k) => available(p, k) < cost[k]!,
    )
  )
    return;
  return { index, picture: room.kind + "-" + index };
}

// Keep the same node throughout a step, even as the HUD repaints.
export function footerCue(button: HTMLElement, picture?: string) {
  if ((button.dataset.cue || "") === (picture || "")) return;
  button.classList.toggle("quest-next", !!picture);
  button.querySelector(".quest-cue")?.remove();
  if (!picture) {
    delete button.dataset.cue;
    return;
  }
  button.dataset.cue = picture;
  button.insertAdjacentHTML("beforeend", questCue(picture));
  if (picture === "tent-0")
    button.lastElementChild!.classList.add("furnish-cue");
}

export function planAction(button: string, picture: string) {
  return `<span class="quest-plan">${questCue(picture)}${button}</span>`;
}

// Follow the enabled control inside the current panel. Do not point to the
// other recipes or secondary actions that share a highlighted row.
export function panelCue(panel: HTMLElement, tab: string, q: Goal, p: Player) {
  function mark(selector: string, picture: string) {
    const target = panel.querySelector<HTMLElement>(selector);
    if (!target || target.matches(":disabled")) return false;
    if (!target.querySelector(".quest-cue"))
      target.insertAdjacentHTML("afterbegin", questCue(picture));
    return true;
  }
  const action = (op: string, picture: string) =>
    mark(`button[data-op="${op}"]:enabled`, picture);
  switch (tab) {
    case "build":
      if (q.hint?.startsWith("work-")) {
        const uid = q.hint.slice(5);
        if (!action("help:" + uid, "avatar-hammer"))
          action("supply::" + uid, q.picture);
      }
      break;
    case "industry": {
      const section = panel.querySelector<HTMLElement>(".works-panel");
      if (!section) break;
      const station = section.dataset.station;
      const b = p.buildings.find(
        (s) => s.uid === p.activeWorkshop && s.kind === station,
      );
      if (!b) break;
      const tier = lessonTier(q.reward);
      const guide = (text: string) => {
        const note = document.createElement("div");
        note.className = "gear-instruction";
        const title = document.createElement("strong");
        title.textContent = q.title;
        note.append(title, document.createTextNode(text));
        section.querySelector(".works-sign")?.after(note);
      };
      const upgrade = (picture: string) =>
        mark('button[data-station-upgrade="' + station + '"]', picture);
      const finished = waitingGear(b);
      if (
        finished &&
        !q.reward &&
        q.hint === station &&
        q.picture === station
      ) {
        guide(
          "Tap the marked piece or drag it from Finished items to your pack.",
        );
        mark(
          '.station-output [data-stack-key="' + CSS.escape(finished.uid) + '"]',
          station,
        );
        break;
      }
      if (tier && (station === "haft" || station === "leatherworks")) {
        const metal = tier === 3 ? "bronze" : "copper";
        const { tip, order } = gearLesson(p, b, tier);
        if (b.level < tier) {
          guide(tip);
          upgrade(b.level === 1 ? "copper" : "bronze");
          break;
        }
        if (order) {
          guide(tip);
          const st = b.industry!;
          if (st.paused) action("industryPause", station);
          else if (st.queue[0] === order && !order.delegate) {
            if (!st.manual) action("industryWork", station);
            else if (smithRecipes[order.key].heat && !st.heat && !st.autoFuel) {
              if (
                !action(
                  "industryFuel:" + st.fuel,
                  st.fuel === "wood" ? "logs" : "charcoal",
                )
              )
                action(
                  "industryAuto:" + (st.fuel === "wood" ? "charcoal" : "wood"),
                  st.fuel === "wood" ? "charcoal" : "logs",
                );
            }
          }
          break;
        }
        const tierButton = section.querySelector(
          '[data-op="orderTier::' + tier + '"]',
        );
        if (tier > 1 && tierButton?.getAttribute("aria-pressed") === "false") {
          guide(
            "Select " +
              (tier === 2 ? "Copper" : "Bronze") +
              " to see the qualifying recipes.",
          );
          action("orderTier::" + tier, metal);
          break;
        }
        const choices = section.querySelectorAll<HTMLElement>(
          ".station-recipe[data-recipe]",
        );
        for (const row of choices) {
          const key = row.dataset.recipe!;
          if (!qualifies(key, tier)) continue;
          row.classList.add("quest-pattern");
          const r = smithRecipes[key];
          if (action("industryQueue:" + key, r.art ?? station)) {
            const sprite = row.querySelector<HTMLImageElement>(":scope > img");
            const badge = row.querySelector<HTMLImageElement>(".quest-cue img");
            if (sprite && badge) badge.src = sprite.src;
          }
        }
        const delegated = section.querySelector(
          '[data-op="orderWorker"][aria-pressed=true]',
        );
        const finishedChoices=Array.from(choices).filter(row=>qualifies(row.dataset.recipe!,tier));
        const missing = finishedChoices.filter((row) =>
          row.querySelector(".order-need"),
        ).length;
        const description = delegated
          ? "Your worker uses town storage."
          : missing === finishedChoices.length
            ? tip
            : (tier > 1
                ? "Light the hearth and stay idle."
                : "Stay idle to finish.") +
              (missing ? " Use the compass for missing ingredients." : "");
        guide("Select Make on any gold recipe. " + description);
        break;
      }
      if (station !== q.hint || section.querySelector(".order-row progress"))
        break;
      if (q.reward === "firstTin" && b.level < 2) {
        upgrade("copper");
        break;
      }
      const ingot =
        q.reward === "firstCopper"
          ? "copper"
          : q.reward === "firstTin"
            ? "tin"
            : q.reward === "firstBronze"
              ? "bronze"
              : q.reward === "firstCoal"
                ? "charcoal"
                : "";
      if (ingot) action("industryQueue:" + ingot, ingot);
      break;
    }
    case "weaver":
      if (q.reward === "basketCraft") action("craftBasket", "basket");
      break;
    case "inventory":
      if (p.craft) return;
      if (action("claimGift", p.tutorial.bowPending ? "kit-bow" : "kit-arrows"))
        return;
      if (q.tool && q.reward !== "equip_"+q.tool &&
          !(p.equipped[q.tool] && !p.toolCondition[q.tool]?.hp && !q.reward)) {
        if (action(q.tool==="axe"?"openAxe":"openTool:"+q.tool, "avatar-"+q.tool)) return;
        if (panel.querySelector('.axe-plan[data-tool="'+q.tool+'"]')) {
          if (q.gather.length) {
            const ready = panel.querySelector<HTMLButtonElement>('[data-op^="makeComponent:"]:enabled');
            if (ready && !ready.closest('.axe-plan')?.querySelector('.axe-slot[aria-pressed=true][data-ready=true]')) {
              const component = ready.dataset.op!.split(":")[1];
              if (mark('[data-op^="makeComponent:"]:enabled',component)) return;
            }
            for (const key of q.gather) {
              if (mark('[data-op^="findPart:' + key + ':"]:enabled', key === "wood" ? "branch" : key === "stone"?"pebble":key)) return;
            }
            const key = q.gather[0];
            if (action("axeSlot:" + (key === "wood" ? "handle" : key === "fiber" ? "cord" : "head"), key === "wood" ? "branch" : key === "stone"?"pebble":key)) return;
          }
          if (action("craftTool:"+q.tool, "avatar-"+q.tool)) return;
          if (["flake", "axeHead","pickHead","hammerHead","spearPoint", "plantCord"].includes(q.picture)) {
            if (mark('[data-op^="makeComponent:' + q.picture + ':"]:enabled', q.picture)) return;
            if (action("partStep:" + q.picture, q.picture)) return;
            if (q.picture === "plantCord" && action("pickPart:cord", q.picture)) return;
            if (mark('.axe-slot[data-ready="false"]', q.picture)) return;
          }
        }
      }
      if (q.tool && q.hint === "inventory") {
        const picture = "avatar-" + q.tool;
        if (q.tool === "axe" && ["flake","axeHead","plantCord"].includes(q.picture) &&
          mark('[data-op^="makeComponent:' + q.picture + ':"]:enabled', q.picture)) return;
        if (p.equipped[q.tool] && !p.toolCondition[q.tool]?.hp && !q.reward) {
          mark('[data-tool-slot="' + q.tool + '"]', picture);
          return;
        }
        if (
          mark(
            '.tool-recipe.suggested :is([data-op^="equip:"],[data-op^="craftTool:"]):enabled',
            picture,
          )
        )
          return;
        if (q.reward === "equip_" + q.tool)
          mark(".tool-belt .slot.suggested", picture);
        else if (!panel.querySelector(".tool-recipe"))
          action("crafting", picture);
        return;
      }
      if (q.reward === "basketCraft") {
        if (panel.querySelector(".basket-recipe")) {
          if (!action("craftBasket", "basket")) action("visitWeaver", "weaver");
        } else if (q.hint === "weaver") action("crafting", "basket");
      }
      if (q.reward === "arrowCraft") {
        if (!panel.querySelector('[data-op="arrowRecipe"]'))
          action("crafting", "kit-arrows");
        else action("arrowRecipe", "bench");
      }
      if (q.reward === "equip_bow")
        mark('.guided-action [data-op^="equip:bow:"]:enabled', "kit-bow");
      if (q.reward === "arrowDelivery") action("deliverArrows", "kit-arrows");
      if (!q.reward)
        mark(
          '[data-guide="take"] [data-op="takeArrows"]:enabled',
          "kit-arrows",
        );
      break;
    case "town":
      if (
        q.hint === "assign-basket" &&
        panel.querySelector(".job-guide .exchange")
      ) {
        const basket = panel.querySelector(
          '[data-side="pack"][data-item="basket"]',
        );
        if (basket) basket.classList.add("gift-target");
        else action("walkToResident", "basket");
      }
      if (q.hint === "storage" || q.action === "townPage:storage")
        mark('[data-op="townPage:storage"]:not([aria-current])', "house-2");
      break;
    case "tanning":
      if (q.hint === "rack" && !mark("[data-rack]", "hide"))
        action("collectLeather", "leather");
      break;
    case "meet":
      if (q.hint === "settler")
        action("welcome", q.reward === "reed" ? "kit-woodenSpear" : "mushroom");
      if (q.hint === "moss") action("inviteMoss", "kit-bow");
      if (q.hint === "meetreed") action("recruit:reed", "kit-woodenSpear");
      if (q.hint === "meetfarm" || q.hint === "meetforge")
        action("recruit:" + q.hint.slice(4), q.picture);
      break;
    case "interior":
      if (q.reward === "visit" || q.reward === "blade")
        action("quest", "forge-0");
      if (q.reward === "enhance") action("workshop", "fitting");
      break;
    case "workshop":
      if (p.craft) return;
      if(q.reward==="arrowCraft" || q.picture==="kit-arrows"){
        const part=(["arrowShaft","arrowPoint","fletching"] as const).find(k=>!available(p,k));
        const next=awaitingPickup(p,"arrow")?"arrow":part;
        if(next&&awaitingPickup(p,next))mark('.station-output [data-item="'+next+'"]',"kit-arrows");
        else action(part?"craftPart:"+part:"craftArrows","kit-arrows");
        return;
      }
      if (q.reward === "practice") action("practice", "avatar-spear");
      else if (
        q.hint === "bench" &&
        (lessonTier(q.reward) ||
          q.action === "guideRecipe" ||
          (q.reward === "repair" && !available(p, "binding")))
      ) {
        const part =
          q.action === "guideRecipe"
            ? q.picture
            : q.reward === "repair"
              ? "binding"
              : q.gather[0];
        if (
          part === "binding" ||
          part === "spearhead" ||
          part === "fitting" ||
          part === "plank"
        ) {
          if (awaitingPickup(p, part))
            mark('.station-output [data-item="' + part + '"]', part);
          else action(part === "plank" ? "saw" : "craftPart:" + part, part);
        }
      } else if (q.reward === "repair" || q.reward === "salvage") {
        const index = p.bag.findIndex(
          (s) => s?.gear?.source === "Reed’s practice spear",
        );
        if (index !== -1)
          mark(`.pack-pane .cell[data-cell="${index}"]`, "avatar-spear");
      } else if (q.reward === "enhance" && !available(p, "fitting"))
        action("craftPart:fitting", "fitting");
      else if (q.reward === "bronzeSaw" && q.hint === "bench")
        action("installSaw", "bronze");
      else if (
        q.hint === "bench" &&
        (q.picture === "plank" || q.gather.includes("plank"))
      ) {
        if (awaitingPickup(p, "plank"))
          mark('.station-output [data-item="plank"]', "plank");
        else action("saw", "plank");
      }
      break;
    case "questlog":
      if (q.action)
        action(
          q.action,
          q.tool
            ? "avatar-" + q.tool
            : q.picture === "npc8"
              ? "kit-bow"
              : q.picture,
        );
      break;
  }
}
