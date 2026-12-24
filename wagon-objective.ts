import type { Player } from "./world.ts";
import { carriedWheels, waitingWheels } from "./cart.ts";
import { awaitingPickup } from "./craft-site.ts";
import { prize } from "./quest-rewards.ts";

export function wagonObjective(p: Player) {
  if (
    !p.campaign ||
    (!p.cart.built && !p.buildings.some((b) => b.kind === "storehouse")) ||
    Object.hasOwn(p.questHistory, "haul")
  )
    return;
  const shop = p.buildings.some((b) => b.kind === "wagonshop");
  const plan = p.projects.some((j) => j.kind === "wagonshop");
  const { built, hitched, cargo } = p.cart;
  const wheels = carriedWheels(p);
  const reward =
    built || p.handcart || awaitingPickup(p, "handcart")
      ? "haul"
      : !shop
        ? "wagonshop"
        : wheels < 2
          ? "wheel"
          : "handcart";
  const goal = !shop
    ? plan
      ? "Finish the building site."
      : "Place the workshop in your clearing."
    : p.handcart
      ? "Hitch your cart at the workshop."
      : awaitingPickup(p, "handcart")
        ? "Collect the handcart."
        : waitingWheels(p)
          ? "Collect the finished wheels."
          : !built
            ? wheels < 2
              ? `Make two wheels · ${wheels} / 2 ready`
              : "Fit both wheels at the workshop."
            : !hitched
              ? "Hitch your handcart to pull it."
              : !cargo
                ? "Pull your cart to a shared chest and choose Load chest."
                : p.zone === p.name
                  ? "Place the chest on open ground nearby."
                  : "Follow the trails back to your clearing.";
  return { goal, reward, title: prize(reward).title, shop, built } as const;
}
