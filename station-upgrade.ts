import { ChevronsUp, Crown, Hammer } from "lucide";
import {
  describe,
  duration,
  remaining,
  stages,
  supplied,
  type Cost,
  type Project,
} from "./construction";
import { stationAddress } from "./exchanges";
import { icon } from "./icons";
import { materials } from "./inventory";
import { requirements } from "./material-ui";
import { isStation, serviceCap } from "./stations";
import { toolError } from "./tools";
import { isWorks, works } from "./works";
import type { Player, Site } from "./world";
import "./station-upgrade.css";

type Send = (op: string, key: string, i: number, x: number, y: number) => void;
let open = "";
const siteKey = (p: Player, b: Site) =>
  [p.id, b.kind, b.x, b.y, p.buildings.indexOf(b)].join("-");
export function openStationUpgrade(p: Player, b: Site) {
  open = siteKey(p, b);
}

// Keep tick-dependent HTML out of the inventory's layout cache. The button
// and progress element stay mounted as the player or a builder does work.
export function stationUpgrade(p: Player, b: Site) {
  if (!isStation(b.kind) && !isWorks(b.kind)) return "";
  return `<div class="station-upgrade" data-upgrade-site="${siteKey(p, b)}" data-address="${stationAddress(p, b)}">
    <button type="button" data-station-upgrade="${b.kind}" aria-expanded="false"></button>
    <div class="tier-details" hidden></div></div>`;
}

function benefit(b: Site) {
  if (b.kind === "furnace") return "Smelt tin and cast bronze.";
  if (b.kind === "haft" || b.kind === "leatherworks") {
    const metal = b.level === 1 ? "copper" : "bronze";
    return (
      "Craft and service " +
      metal +
      (b.kind === "haft" ? " tools and weapons." : " armor.")
    );
  }
  return isStation(b.kind)
    ? "Service gear through item level " + serviceCap(b.kind, b.level + 1) + "."
    : "";
}

function costs(list: ReturnType<typeof stages>, job?: Project) {
  const cost: Cost = {},
    missing: Cost = {};
  for (const { cost: stage } of list.slice(job?.stage ?? 0)) {
    for (const k of materials)
      if (stage[k]) cost[k] = (cost[k] ?? 0) + stage[k];
  }
  for (const k of materials)
    if (cost[k]) missing[k] = cost[k] - (job?.paid[k] ?? 0);
  return missing;
}

function action(op: string, label: string, tip: string, blocked = false) {
  return `<button type="button" data-tier-action="${op}" aria-label="${tip}" ${blocked ? "disabled" : ""}>${label}</button>`;
}

const snapshots = new WeakMap<HTMLElement, string>();
function paint(root: HTMLElement, p: Player, b: Site) {
  const kind = b.kind;
  if (!isWorks(kind) && !isStation(kind)) return;
  const max = b.level >= (isWorks(kind) ? works[kind].length : 3);
  const job = b.uid
    ? p.projects.find((j) => j.upgrade === b.uid && j.kind === kind)
    : undefined;
  const list = stages(kind, job ? job.fromLevel : b.level);
  const stage = list[job?.stage ?? 0];
  const hammer = toolError(p, "hammer");
  const total = costs(list, job);
  const short: Cost = {};
  for (const k of materials)
    if ((total[k] ?? 0) > p[k]) short[k] = total[k]! - p[k];
  const lacks = describe(short);
  const missing = [lacks && "Need " + lacks, hammer]
    .filter(Boolean)
    .join(" · ");
  const next =
    "Tier " +
    (b.level + 1) +
    (isWorks(kind) && !max ? " · " + works[kind][b.level] : "");
  const ready = !!job && supplied(job);
  const phase = max ? "max" : job ? "active" : missing ? "locked" : "ready";
  const progress = job
    ? Math.floor(
        (100 * (job.stage + job.progress / duration(job))) / list.length,
      )
    : 0;
  const toggle = root.querySelector<HTMLButtonElement>(
    "button[data-station-upgrade]",
  )!;
  const details = root.querySelector<HTMLElement>(".tier-details")!;
  const expanded = root.dataset.upgradeSite === open;
  root.dataset.job = String(job?.uid ?? 0);
  root.dataset.stage = String(job?.stage ?? 0);
  root.dataset.tier = kind + "-" + b.level;
  if (toggle.dataset.state !== phase) {
    toggle.dataset.state = phase;
    const cue = toggle.querySelector(".quest-cue");
    toggle.innerHTML = icon(max ? Crown : job ? Hammer : ChevronsUp);
    if (cue) toggle.append(cue);
  }
  toggle.style.setProperty("--tier-progress", progress + "%");
  toggle.setAttribute("aria-expanded", String(expanded));
  const heading = max
    ? "Tier " + b.level + " · Maximum tier"
    : (job ? "Upgrading · " : "Upgrade to ") + next;
  toggle.setAttribute(
    "aria-label",
    max
      ? heading
      : [
          heading,
          job && progress + "%",
          missing || (ready ? "Hold to hammer" : "Materials ready"),
          benefit(b),
        ]
          .filter(Boolean)
          .join(" · "),
  );
  details.hidden = !expanded;
  if (!expanded) return;
  const canDeliver = materials.some(
    (k) => (stage.cost[k] ?? 0) > (job?.paid[k] ?? 0) && p[k] > 0,
  );
  const button = !job
    ? action(
        "tierStart",
        "Start upgrade",
        "Start a project. Deliver supplies separately or assign a builder.",
      )
    : ready
      ? action(
          "tierHammer",
          "Hold to hammer",
          hammer || "Hold for repeated strikes. Release to stop.",
          !!hammer,
        )
      : action(
          "tierDeliver",
          "Deliver from pack",
          canDeliver
            ? "Deliver carried materials for this stage"
            : "Carry " + remaining(job),
          !canDeliver,
        );
  const refund = job && describe(job.paid);
  const body =
    `<strong>${heading}</strong>` +
    (max
      ? ""
      : `
    <small>${benefit(b)}</small>
    ${job ? `<div class="tier-meter"><progress aria-label="Upgrade progress" max="100"></progress><b></b></div>` : ""}
    <div class="tier-supplies"><b>${job ? stage.name + " · Delivered" : "In pack"}</b>
    ${requirements(p, job ? stage.cost : total, job ? job.paid : p)}</div>
    ${job && list.length > job.stage + 1 ? `<small>Later stages · ${describe(costs(list.slice(job.stage + 1)))}</small>` : ""}
    ${missing ? `<small class="tier-missing">${missing}</small>` : ""}
    <div class="tier-actions">${button}
    ${job ? action("tierCancel", "Cancel upgrade", refund ? "Return " + refund + " to town storage. Completed stages are spent." : "Cancel this project. Completed stages are spent.") : ""}</div>
    <small>Builders use town storage.${job ? (refund ? " Cancel returns " + refund + " to storage." : "") + (job.stage ? " Earlier stages are spent." : "") : ""}</small>`);
  if (snapshots.get(details) !== body) {
    const focused =
      details.querySelector<HTMLButtonElement>("button:focus")?.dataset
        .tierAction;
    details.innerHTML = body;
    snapshots.set(details, body);
    if (focused)
      details
        .querySelector<HTMLButtonElement>("[data-tier-action]:enabled")
        ?.focus({ preventScroll: true });
  }
  if (job && !max) {
    details.querySelector("progress")!.value = progress;
    details.querySelector(".tier-meter b")!.textContent = progress + "%";
  }
}

export function paintStationUpgrade(modal: HTMLElement, p: Player) {
  const root = modal.querySelector<HTMLElement>("[data-upgrade-site]");
  if (!root) return;
  const b = p.buildings.find(
    (b) => stationAddress(p, b) === Number(root.dataset.address),
  );
  if (!b) return;
  paint(root, p, b);
}

export function bindStationUpgrade(
  modal: HTMLDialogElement,
  send: Send,
  refresh: () => void,
) {
  let timer = 0,
    pointer = -1,
    key = "";
  const stop = () => {
    window.clearInterval(timer);
    timer = 0;
    pointer = -1;
    key = "";
  };
  const trigger = (target: EventTarget | null) =>
    target instanceof Element
      ? target.closest<HTMLButtonElement>(".station-upgrade button:enabled")
      : null;
  const issue = (button: HTMLButtonElement) => {
    const root = button.closest<HTMLElement>("[data-upgrade-site]")!;
    const d = root.dataset;
    const focused = button === document.activeElement;
    send(button.dataset.tierAction!, d.tier!, +d.address!, +d.job!, +d.stage!);
    refresh();
    // Material changes may repaint the adjoining pack and replace the whole panel.
    if (focused && !button.isConnected) {
      const live = modal.querySelector<HTMLElement>("[data-upgrade-site]");
      if (live?.dataset.upgradeSite === open)
        (
          live.querySelector<HTMLButtonElement>(
            '[data-tier-action]:enabled:not([data-tier-action="tierCancel"])',
          ) ?? live.querySelector<HTMLButtonElement>("[data-station-upgrade]")
        )?.focus({ preventScroll: true });
    }
  };
  function hold(button: HTMLButtonElement) {
    const d = button.closest<HTMLElement>("[data-upgrade-site]")!.dataset;
    const job = d.job,
      stage = d.stage;
    issue(button);
    timer = window.setInterval(() => {
      const live = modal.querySelector<HTMLButtonElement>(
        '[data-tier-action="tierHammer"]:enabled',
      );
      const current = live?.closest<HTMLElement>(
        "[data-upgrade-site]",
      )?.dataset;
      if (
        !modal.open ||
        !live ||
        !current ||
        current.job !== job ||
        current.stage !== stage ||
        current.upgradeSite !== open ||
        document.hidden
      )
        return stop();
      issue(live);
    }, 100);
  }
  modal.addEventListener("click", (e) => {
    const b = trigger(e.target);
    if (!b) return;
    e.stopPropagation();
    if (b.dataset.stationUpgrade) {
      const id = b.closest<HTMLElement>("[data-upgrade-site]")!.dataset
        .upgradeSite!;
      open = open === id ? "" : id;
      refresh();
    } else if (b.dataset.tierAction !== "tierHammer" || e.detail === 0)
      issue(b);
  });
  modal.addEventListener("pointerdown", (e) => {
    const b = trigger(e.target);
    if (!b || b.dataset.tierAction !== "tierHammer" || e.button !== 0 || timer)
      return;
    pointer = e.pointerId;
    modal.setPointerCapture(pointer);
    b.focus({ preventScroll: true });
    hold(b);
  });
  const release = (e: PointerEvent) => {
    if (e.pointerId === pointer) stop();
  };
  window.addEventListener("pointerup", release, true);
  window.addEventListener("pointercancel", release, true);
  modal.addEventListener("lostpointercapture", release);
  modal.addEventListener("keydown", (e) => {
    if (e.key === "Tab") stop();
    const b = trigger(e.target);
    if (!b || (e.key !== " " && e.key !== "Enter")) return;
    e.stopPropagation();
    if (e.repeat) {
      e.preventDefault();
      return;
    }
    if (b.dataset.tierAction !== "tierHammer") return;
    e.preventDefault();
    if (timer) return;
    key = e.key;
    hold(b);
  });
  window.addEventListener(
    "keyup",
    (e) => {
      if (e.key === key) stop();
    },
    true,
  );
  window.addEventListener("blur", stop);
  modal.addEventListener("close", () => {
    stop();
    open = "";
  });
}
