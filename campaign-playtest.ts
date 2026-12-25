import { chapterFor } from "./chapters";
import { questIds, type QuestId } from "./quest-rewards";
import { decodeRun, type Run } from "./playtest";
import { timeText } from "./clock";

type Entry = {
  id: string;
  title: string;
  quest?: QuestId;
  phase: "before" | "after" | "preventive" | "exhausted";
  tick: number;
  objective: string;
  file: string;
};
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
    !index.checkpoints.every(
      (e) =>
        e &&
        /^[\w-]+\.json$/.test(e.file) &&
        typeof e.title === "string" &&
        typeof e.objective === "string" &&
        Number.isSafeInteger(e.tick) &&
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
export async function campaignRun(id: string, expected?: string): Promise<Run> {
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

export async function campaignList(
  root: HTMLElement,
  launch: (id: string, hash: string) => void,
) {
  root.textContent = "Loading campaign…";
  try {
    const index = await manifest();
    root.replaceChildren();
    const intro = document.createElement("p");
    intro.textContent =
      "Traditional · Seed " +
      index.seed +
      " · Play from a milestone and continue the story.";
    root.append(intro);
    const chapters = new Map<string, HTMLElement>();
    function section(title: string) {
      const found = chapters.get(title);
      if (found) return found;
      const box = document.createElement("details");
      box.open = chapters.size === 0;
      const heading = document.createElement("summary");
      heading.textContent = title;
      box.append(heading);
      root.append(box);
      chapters.set(title, box);
      return box;
    }
    function row(group: string, title: string, description: string) {
      const el = document.createElement("div");
      el.className = "campaign-step";
      const label = document.createElement("div");
      const name = document.createElement("b"),
        tip = document.createElement("small");
      name.textContent = title;
      tip.textContent = description;
      label.append(name, tip);
      el.append(label);
      section(group).append(el);
      return el;
    }
    function add(el: HTMLElement, e: Entry, text: string) {
      const button = document.createElement("button");
      button.textContent = text;
      button.dataset.checkpoint = e.id;
      button.dataset.tip = timeText(e.tick) + " · " + e.objective;
      button.setAttribute("aria-label", text + " · " + e.title);
      button.onclick = () => launch(e.id, index.sourceHash);
      el.append(button);
    }
    for (const e of index.checkpoints.filter((e) => !e.quest)) {
      const worn = e.phase === "exhausted";
      add(
        row(
          "Tool maintenance",
          worn ? "Replace a binding" : "Preventative maintenance",
          worn
            ? "The axe has stopped working. Fit a fresh binding."
            : "Change the binding before the next tree.",
        ),
        e,
        "Play",
      );
    }
    for (const e of index.checkpoints) {
      if (!e.quest || e.phase !== "before") continue;
      const ch = chapterFor(e.quest);
      const line = row(ch.title, e.title, ch.steps[e.quest] ?? e.objective);
      add(line, e, "Before");
      const after = index.checkpoints.find(
        (x) => x.quest === e.quest && x.phase === "after",
      );
      if (after) add(line, after, "After");
    }
  } catch {
    root.textContent =
      "Campaign checkpoints unavailable. Rebuild the game or choose a feature test.";
  }
}
