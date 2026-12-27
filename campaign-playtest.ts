import { chapters } from "./chapters";
import { prize, questIds, type QuestId } from "./quest-rewards";
import { decodeRun, type Run } from "./playtest";
import { timeText } from "./clock";
import { questEdges } from "./quest-graph";
import { mountQuestMap } from "./quest-map";
import {
  campaignCoverage,
  type CampaignCheckpoint as Entry,
} from "./campaign-checkpoints";
import type { Player } from "./world";
type Index = {
  version: 1;
  seed: number;
  sourceHash: string;
  checkpoints: Entry[];
};

let catalog: Promise<Index> | undefined;
async function readIndex(): Promise<Index> {
  const response = await fetch("/campaign/index.json", { cache: "no-store" });
  if (!response.ok) throw Error("Campaign unavailable");
  const index: Index = await response.json();
  if (
    index.version !== 1 ||
    !Number.isSafeInteger(index.seed) ||
    !/^[a-f0-9]{64}$/.test(index.sourceHash) ||
    !Array.isArray(index.checkpoints) ||
    !index.checkpoints.length ||
    new Set(index.checkpoints.map((e) => e.id)).size !==
      index.checkpoints.length ||
    !index.checkpoints.every(
      (e) =>
        e &&
        typeof e.id === "string" &&
        /^[\w-]+$/.test(e.id) &&
        typeof e.file === "string" &&
        /^[\w-]+\.json$/.test(e.file) &&
        (e.quest
          ? e.phase === "before" || e.phase === "after"
          : e.phase === "preventive" || e.phase === "exhausted") &&
        typeof e.title === "string" &&
        typeof e.objective === "string" &&
        Number.isSafeInteger(e.tick) &&
        (e.earned === undefined ||
          (Array.isArray(e.earned) &&
            e.earned.every((q) => questIds.includes(q)))) &&
        (e.quest === undefined || questIds.includes(e.quest)),
    )
  )
    throw Error("Invalid campaign list");
  return index;
}
function manifest() {
  return (catalog ??= readIndex().catch((e) => {
    catalog = undefined;
    throw e;
  }));
}
export async function campaignRun(
  id: string,
  expected?: string,
  towards?: QuestId,
): Promise<Run> {
  const index = await manifest();
  if (expected && index.sourceHash !== expected)
    throw Error("Campaign changed");
  const entry = index.checkpoints.find((e) => e.id === id);
  if (!entry) throw Error("Missing campaign step");
  const response = await fetch("/campaign/" + entry.file, {
    cache: "no-store",
  });
  if (!response.ok) throw Error("Missing campaign save");
  const run = decodeRun(await response.text());
  if (
    run.world.terrain.seed !== index.seed ||
    run.world.t !== entry.tick ||
    run.world.players.length !== 3 ||
    entry.earned?.some(
      (q) => !Object.hasOwn(run.world.players[0].questHistory, q),
    ) ||
    (towards &&
      (entry.phase !== "after" ||
        !entry.quest ||
        Object.hasOwn(run.world.players[0].questHistory, towards))) ||
    (entry.quest &&
      Object.hasOwn(run.world.players[0].questHistory, entry.quest) !==
        (entry.phase === "after"))
  )
    throw Error("Mismatched campaign save");
  run.origin = {
    id: entry.id,
    title: entry.title,
    sourceHash: index.sourceHash,
  };
  run.paused = false;
  return run;
}

export type CampaignProgress = { player: Player; tracked?: QuestId };
export function campaignExplorer(
  root: HTMLElement,
  launch: (id: string, hash: string, towards?: QuestId) => void,
  progress: () => CampaignProgress | undefined,
  controls: () => void,
) {
  root.innerHTML = `<div class="campaign-heading">
   <span class="campaign-count"></span>
   <div class="campaign-switch" role="group" aria-label="Campaign view">
    <button type="button" data-campaign-view="map" aria-pressed="true">Quest map</button>
    <button type="button" data-campaign-view="list" aria-pressed="false">List</button>
    <button type="button" class="campaign-controls">Controls &amp; saves ↓</button>
   </div></div>
   <div class="campaign-quest-map"></div>
   <div class="campaign-chapters" hidden></div>
   <div class="campaign-maintenance"></div>`;
  const find = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const graph = find(".campaign-quest-map"),
    list = find(".campaign-chapters"),
    extra = find(".campaign-maintenance");
  const mapButton = find('[data-campaign-view="map"]'),
    listButton = find('[data-campaign-view="list"]');
  const count = find(".campaign-count");
  find(".campaign-controls").onclick = controls;
  let generation = 0;
  let view: "map" | "list" = "map";

  async function refresh() {
    const token = ++generation;
    const index = await manifest().catch(() => undefined);
    if (token !== generation || root.hidden || !root.isConnected) return;
    const entries = index?.checkpoints ?? [];
    const { coverage, before, after, nearest } = campaignCoverage(
      entries,
      questEdges(),
      questIds,
    );
    count.textContent = index
      ? "Traditional · Seed " +
        index.seed +
        " · " +
        Object.keys(coverage).length +
        "/" +
        questIds.length +
        " quests with saves"
      : "Checkpoint files unavailable · Browse only";
    function add(el: HTMLElement, e: Entry, text: string, towards?: QuestId) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = text;
      if (towards) button.dataset.prerequisite = e.id;
      else button.dataset.checkpoint = e.id;
      button.dataset.tip = timeText(e.tick) + " · " + e.objective;
      button.setAttribute(
        "aria-label",
        towards ? text : text + " · " + e.title,
      );
      button.onclick = () => launch(e.id, index!.sourceHash, towards);
      el.append(button);
    }
    function actions(id: QuestId) {
      const buttons = document.createElement("div");
      buttons.className = "campaign-actions";
      const start = before.get(id),
        finish = after.get(id),
        fallback = nearest[id];
      if (start) add(buttons, start, "Play before");
      if (finish) add(buttons, finish, "Play after");
      if (!start && !finish) {
        const hint = document.createElement("small");
        hint.textContent = index
          ? "No exact checkpoint"
          : "Checkpoints unavailable";
        buttons.append(hint);
        if (fallback) {
          const save = after.get(fallback)!;
          add(buttons, save, "Start after “" + save.title + "”", id);
        }
      }
      return buttons;
    }
    function section(parent: HTMLElement, title: string, open = false) {
      const box = document.createElement("details");
      box.open = open;
      const heading = document.createElement("summary");
      heading.textContent = title;
      box.append(heading);
      parent.append(box);
      return box;
    }
    function row(group: HTMLElement, title: string, description: string) {
      const el = document.createElement("div");
      el.className = "campaign-step";
      const label = document.createElement("div");
      const name = document.createElement("b"),
        tip = document.createElement("small");
      name.textContent = title;
      tip.textContent = description;
      label.append(name, tip);
      el.append(label);
      group.append(el);
      return el;
    }
    const live = progress();
    if (view === "map") {
      list.replaceChildren();
      mountQuestMap(graph, {
        mode: "campaign",
        player: live?.player,
        tracked: live?.tracked,
        coverage,
        nearest,
        actions,
      });
    } else {
      graph.replaceChildren();
      list.replaceChildren();
      for (const chapter of chapters) {
        const box = section(
          list,
          chapter.title,
          live?.tracked
            ? chapter.ids.includes(live.tracked)
            : chapter === chapters[0],
        );
        for (const id of chapter.ids) {
          const el = row(box, prize(id).title, chapter.steps[id] ?? "");
          el.dataset.campaignQuest = id;
          el.append(actions(id));
        }
      }
    }
    const maintenance = entries.filter((e) => !e.quest);
    extra.replaceChildren();
    if (maintenance.length) {
      const box = section(extra, "Tool maintenance");
      for (const e of maintenance) {
        const worn = e.phase === "exhausted";
        add(
          row(
            box,
            worn ? "Replace a binding" : "Preventative maintenance",
            worn
              ? "The axe has stopped working. Fit a fresh binding."
              : "Change the binding before the next tree.",
          ),
          e,
          "Play",
        );
      }
    }
  }
  function show(next: typeof view) {
    if (next === view) return;
    view = next;
    const map = next === "map";
    mapButton.setAttribute("aria-pressed", String(map));
    listButton.setAttribute("aria-pressed", String(!map));
    graph.hidden = !map;
    list.hidden = map;
    void refresh();
  }
  mapButton.onclick = () => show("map");
  listButton.onclick = () => show("list");
  return refresh;
}
