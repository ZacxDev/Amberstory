import "./goal-tracker.css";
import type { Cord } from "./axe-model";
import { activities, questSeen, type Goal } from "./field-book";
import { further } from "./catalog-guide";
import { objective } from "./journal";
import { outline, pathGuide, type Step } from "./unlock-path";
import type { Player, World } from "./world";

type Button = (op: string, title: string, body?: string, reason?: string) => string;
let open = false;
export const toggleSteps = () => void (open = !open);

// Where the next step is done. The catalog opens its own entries.
export function nextAction(step: Step | undefined, goal: Goal): [string, string] {
  if (step?.entry) return ["openStep", "Open " + step.entry.name];
  if (step?.open) return [step.open, "Visit workshop"];
  const place = goal.action || (goal.hint ? "map" : "questlog");
  const names: Record<string, string> = { town: "Open Town", map: "Open map", home: "Open map", inventory: "Open Character",
    build: "Open Build", nature: "Regional actions", "townPage:armory": "Open armory", "townPage:storage": "Find storage" };
  return names[place] ? ["openStep", names[place]] : ["openStep", "Quest journal"];
}

// The next step by name, how many are left, and the rest of the way without
// giving away people, quests and places the player has yet to meet.
export function pathSteps(w: World, p: Player, id: string, btn: Button, cord?: Cord) {
  const path = pathGuide(w, p, id, cord), n = path.steps.length;
  if (!path.next) return "";
  const items = activities(p, w.t, objective(p, w.t, w.drops, w), w);
  const rows = outline(p, path, (q) => questSeen(p, items, q));
  return `<p class="goal-next"><b>Next · ${rows[0].label}</b><span>${n} ${n === 1 ? "step" : "steps"} to go</span></p>` +
    (n > 1 ? btn("pathSteps", open ? "Hide the steps" : "Show every step", open ? "Hide steps" : "All steps") : "") +
    (open && n > 1 ? `<ol class="goal-steps">${rows.map((r) =>
      `<li${r.hidden ? ` class="unseen"` : ""}>${r.label}${r.hidden > 1 ? " · " + r.hidden + " steps" : ""}</li>`).join("")}</ol>` : "");
}
export function goalTracker(w: World, p: Player, id: string, btn: Button, cord?: Cord) {
  const { name, next, goal } = pathGuide(w, p, id, cord);
  const [op, label] = nextAction(next, goal);
  return `<div class="gathering-guide goal-tracker" data-goal="${id}"><strong>${name}</strong>${pathSteps(w, p, id, btn, cord)}
    <small>${goal.tip}</small>${next ? btn(op, label, label) : ""}</div>`;
}
export const beyondReach = (w: World, p: Player, id: string) => pathGuide(w, p, id).steps.some((s) => further.test(s.id));
