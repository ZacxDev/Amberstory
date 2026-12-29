// Every device resolves to the same actions. Inputs are local preferences,
// never saved in the campaign, checkpoints or multiplayer snapshots.
export const actions = {
  up: "Move up",
  down: "Move down",
  left: "Move left",
  right: "Move right",
  use: "Interact / work",
  pickup: "Pick up",
  roll: "Roll",
  jump: "Jump",
  toggleWeapon: "Switch melee / ranged",
  attack: "Attack",
  lock: "Lock target",
  guard: "Guard",
  give: "Give materials",
  giveAll: "Give all for batch",
  hub: "Action menu",
  previous: "Previous target",
  next: "Next target",
  inventory: "Character menu",
  map: "World map",
  skills: "Skills",
  character: "Equipment",
  town: "Town",
  build: "Build",
  journal: "Quest journal",
  guide: "Atlas",
  lights: "Lighting",
  party: "Companions",
  roster: "Switch character",
  nextMember: "Next character",
  previousMember: "Previous character",
  craft: "Craft",
  diplomacy: "Diplomacy",
  defense: "Defense",
  flip: "Flip",
  grid: "Placement grid",
  settings: "Settings",
  playtest: "Playtest",
  cancel: "Back / cancel",
};
export type Action = keyof typeof actions;
export const actionList = Object.keys(actions) as Action[];
export type Device = "keyboard" | "gamepad" | "touch";
export const slots = ["primary", "secondary", "pad"] as const;
export type Slot = (typeof slots)[number];
export type Bindings = Record<Action, Record<Slot, string>>;
export const padKeys = [
  "A",
  "B",
  "X",
  "Y",
  "LB",
  "RB",
  "LT",
  "RT",
  "Select",
  "Start",
  "L3",
  "R3",
  "D-pad ↑",
  "D-pad ↓",
  "D-pad ←",
  "D-pad →",
];
const keyboard: Partial<Record<Action, string>> = {
  hub: "`",
  guard: "Z",
  give: "N",
  giveAll: ",",
  up: "W",
  down: "S",
  left: "A",
  right: "D",
  use: "E",
  toggleWeapon: "R",
  pickup: "F",
  roll: "Shift",
  jump: "Space",
  inventory: "I",
  map: "M",
  skills: "K",
  character: "C",
  town: "T",
  build: "V",
  journal: "Q",
  guide: "B",
  lights: "L",
  party: "P",
  roster: "U",
  nextMember: "]",
  previousMember: "[",
  craft: "X",
  diplomacy: "Y",
  defense: "H",
  flip: "R",
  grid: "G",
  settings: "O",
  playtest: "F8",
  cancel: "Escape",
};
const arrows: Partial<Record<Action, string>> = {
  up: "ArrowUp",
  down: "ArrowDown",
  left: "ArrowLeft",
  right: "ArrowRight",
};
const gamepad: Partial<Record<Action, string>> = {
  use: "A",
  roll: "B",
  pickup: "X",
  inventory: "Y",
  previous: "LB",
  next: "RB",
  lock: "LT",
  attack: "RT",
  map: "Select",
  settings: "Start",
  jump: "R3",
  roster: "L3",
  journal: "D-pad ↑",
  party: "D-pad ↓",
  town: "D-pad ←",
  skills: "D-pad →",
};
export function defaults(classic = false): Bindings {
  const primary = classic
    ? { ...keyboard, use: "Space", jump: "J", toggleWeapon: "E" }
    : keyboard;
  return Object.fromEntries(
    actionList.map((action) => [
      action,
      {
        primary: primary[action] ?? "",
        secondary: arrows[action] ?? "",
        pad: gamepad[action] ?? "",
      },
    ]),
  ) as Bindings;
}
export function keyName(key: string) {
  if (key === " ") return "Space";
  return key.length === 1 ? key.toUpperCase() : key;
}
export const validKey = (k: string) =>
  /^(?:[A-Z0-9]|Arrow(?:Up|Down|Left|Right)|Mouse[2345]|Space|Shift|Escape|F(?:[1-9]|1[012])|Home|End|PageUp|PageDown|Insert|Backspace|[.,;'/=\x60\-\[\]\\])$/.test(
    k,
  );
// Flip and switch weapon may share a key because placement and fighting are exclusive.
function contextual(a: Action, b: Action) {
  return (
    (a === "flip" && b === "toggleWeapon") ||
    (b === "flip" && a === "toggleWeapon")
  );
}
export function bindingFor(
  map: Bindings,
  slot: Slot,
  key: string,
  placing = false,
) {
  if (
    placing &&
    key &&
    (slot === "pad"
      ? map.flip.pad === key
      : map.flip.primary === key || map.flip.secondary === key)
  )
    return "flip";
  return conflict(map, slot, key)?.action;
}
export function conflict(
  map: Bindings,
  slot: Slot,
  key: string,
  forAction?: Action,
) {
  if (!key) return;
  for (const action of actionList)
    for (const at of slots) {
      if (
        (!forAction || !contextual(action, forAction)) &&
        (at === "pad") === (slot === "pad") &&
        map[action][at] === key
      )
        return { action, slot: at };
    }
}
export function assign(map: Bindings, action: Action, slot: Slot, key: string) {
  const old = map[action][slot];
  if (key === old) return;
  map[action][slot] = "";
  const existing = conflict(map, slot, key, action);
  if (existing) {
    const replacement = conflict(map, slot, old, existing.action) ? "" : old;
    map[existing.action][existing.slot] = replacement;
    // Swapping away a shared shortcut moves both contextual actions together.
    const also = conflict(map, slot, key, action);
    if (also) map[also.action][also.slot] = replacement;
  }
  map[action][slot] = key;
}
export function readBindings(raw: string | null) {
  const fallback = { map: defaults(), deadzone: 0.2 };
  if (!raw) return fallback;
  try {
    const { map, deadzone } = JSON.parse(raw);
    if (!Number.isFinite(deadzone) || deadzone < 0.05 || deadzone > 0.6)
      return fallback;
    const next = defaults();
    const used = new Map<string, Action[]>();
    for (const action of actionList) {
      const row = map[action];
      if (!row) continue;
      for (const slot of slots) {
        const value = row[slot];
        if (
          typeof value !== "string" ||
          (value &&
            !(slot === "pad" ? padKeys.includes(value) : validKey(value)))
        )
          return fallback;
        const id = (slot === "pad" ? "pad" : "key") + value;
        if (value && used.get(id)?.some((other) => !contextual(other, action)))
          return fallback;
        if (value) used.set(id, [...(used.get(id) ?? []), action]);
        next[action][slot] = value;
      }
    }
    // A newly introduced shortcut must not override an older custom binding.
    for (const action of actionList)
      if (!map[action])
        for (const slot of slots) {
          if (
            used
              .get((slot === "pad" ? "pad" : "key") + next[action][slot])
              ?.some((other) => !contextual(other, action))
          )
            next[action][slot] = "";
        }
    return { map: next, deadzone: Number(deadzone) };
  } catch {
    return fallback;
  }
}
// Radial filtering preserves diagonals and rescales the remaining stick travel.
export function stick(x = 0, y = 0, deadzone = 0.2) {
  const n = Math.hypot(x, y);
  if (!Number.isFinite(n) || n <= deadzone) return { dx: 0, dy: 0 };
  const scale = Math.min(1, (n - deadzone) / (1 - deadzone)) / n;
  return { dx: x * scale, dy: y * scale };
}
