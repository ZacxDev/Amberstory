// The simulation owns all quantities. A UI press echoes the displayed offer
// so a stale multiplayer frame can never authorize a different transfer.
import { handoffOffer, type Offer } from "./craft-supply";
import { industryRecipes } from "./industry";
import { materialName, type Material } from "./inventory";
import type { Player, World } from "./world";
import "./craft-handoff.css";

type Send = (
  op: string,
  key: string,
  worker: number,
  all: number,
  station: number,
) => void;

export function craftHandoff(send: Send) {
  const prompt = document.createElement("section");
  prompt.id = "craft-handoff";
  prompt.setAttribute("aria-label", "Resident request");
  prompt.innerHTML =
    '<b role="status"></b><button type="button"></button><button type="button"></button>';
  prompt.hidden = true;
  document.body.append(prompt);
  const title = prompt.querySelector("b")!;
  const [giveOne, giveAll] = prompt.querySelectorAll("button");
  let current: Offer | undefined;
  let sent = "";
  function give(all: boolean) {
    const req = current;
    if (!req || document.querySelector("dialog[open]")) return false;
    if (req.token !== sent) {
      sent = req.token;
      send("industryGive", req.token, req.worker, Number(all), req.station);
    }
    return true;
  }
  giveOne.onclick = () => give(false);
  giveAll.onclick = () => give(true);
  function paint(
    w: World,
    p: Player,
    visible: boolean,
    key: string,
    allKey = "",
  ) {
    const offer = visible ? handoffOffer(w, p) : undefined;
    prompt.hidden = !offer;
    current = offer;
    if (!offer) return;
    const line = (items: Offer["one"]) =>
      Object.entries(items)
        .map(
          ([id, amount]) =>
            amount + " " + materialName(id as Material).toLowerCase(),
        )
        .join(" · ");
    const label = (el: HTMLElement, text: string) => {
      if (el.textContent !== text) el.textContent = text;
    };
    label(
      title,
      offer.name + " needs supplies for " + industryRecipes[offer.recipe].name,
    );
    label(giveOne, (key ? key + " · " : "") + "Give " + line(offer.one));
    label(
      giveAll,
      (allKey ? allKey + " · " : "") + "Give All " + line(offer.all),
    );
    giveOne.disabled = giveAll.disabled = sent === offer.token;
    giveAll.hidden = offer.count < 2;
  }
  return { paint, give };
}
