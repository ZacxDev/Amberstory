import { art } from "./icons";
import { chapters, chapterFor } from "./chapters";
import { prize, questIds, rewardText, type QuestId } from "./quest-rewards";
import { metContact, pendingInvitations } from "./recruitment";
import { wagonObjective } from "./wagon-objective";
import {
  bronzeSawGoal,
  woodworkingGoal,
  practiceGoal,
  metalGoal,
  findPip,
  objective,
} from "./journal";
import { region, type Region } from "./geography";
import type { Player, World } from "./world";
export type Goal = ReturnType<typeof objective>;
export type Quest = { key: string; goal: Goal; zone: Region };
export function destination(q: Goal): Region {
  if (
    q.hint === "Willowfen" ||
    q.hint === "meetflint" ||
    q.picture === "willow"
  )
    return "Willowfen";
  if (q.picture === "ridge-mine") return "Ridge";
  if (q.reward === "ore" || q.gather.includes("ore")) return "Deepwood";
  if (q.hint === "meetfarm" || q.hint === "Crossroads" || q.reward === "pip")
    return "Crossroads";
  if (
    q.hint === "Outskirts" ||
    q.hint === "rescue" ||
    q.hint === "meetreed" ||
    q.hint === "meetforge" ||
    ["explore", "reed", "rescue", "ember"].includes(q.reward ?? "")
  )
    return "Outskirts";
  return "town";
}
export function activities(p: Player, t: number, main: Goal, w?: World) {
  const all: Quest[] = [{ key: "main", goal: main, zone: destination(main) }];
  function add(
    key: string,
    title: string,
    picture: string,
    detail: string,
    zone: Region,
    options: Partial<Goal>,
  ) {
    all.push({
      key,
      zone,
      goal: {
        title,
        picture,
        detail,
        tip: detail,
        action: "",
        hint: undefined,
        gather: [],
        tool: undefined,
        reward: undefined,
        plan: undefined,
        steps: [],
        ...options,
      },
    });
  }
  // Resolve the other path with the same rules as the main tracker. A pinned
  // lesson can continue after the player has recruited Moss or finished bronze.
  function offer(key: string, goal?: Goal) {
    if (goal && !all.some((item) => item.goal.title === goal.title))
      all.push({ key, goal, zone: destination(goal) });
  }
  offer("metals", metalGoal(p));
  const q = p.questHistory;
  if ("patrol" in q && p.buildings.some((b) => b.kind === "bench")) {
    offer("watch-rescue", objective(p, t, w?.drops, w, "settlement"));
    offer("woodworking", woodworkingGoal(p));
    offer("bronze-saw", bronzeSawGoal(p));
    if ("firstGear" in q && !("salvage" in q))
      offer("practice", practiceGoal(p));
  }
  if ("firstGear" in q) {
    if (!("firstCoal" in p.questHistory)) {
      const kiln = p.buildings.some((b) => b.kind === "kiln");
      add(
        "charcoal",
        kiln ? "Black embers" : "A longer burn",
        "kiln",
        kiln
          ? "Make two charcoal from four wood at the kiln."
          : "Build a charcoal kiln to stretch your supply of firewood.",
        "town",
        kiln
          ? { reward: "firstCoal", hint: "kiln" }
          : { reward: "kiln", plan: "kiln", action: "build" },
      );
    }
    if (!("flint" in p.questHistory) && !metContact(p, "flint"))
      add(
        "keeper",
        "Keeper of the flame",
        "npc9",
        "Find Flint near the western entrance to Willowfen. Bring six food and leave a free bed at home.",
        "Willowfen",
        { reward: "flint", hint: "meetflint", action: "map" },
      );
  }
  if (findPip(p) && main.reward !== "pip")
    add(
      "find-pip",
      "Meet Pip",
      "npc0",
      "Talk to Pip on the east side of King’s Crossing.",
      "Crossroads",
      { hint: "meetfarm", action: "map" },
    );
  const cart = wagonObjective(p);
  if (cart) {
    const zone =
      p.cart.built && !p.cart.hitched
        ? region(p.cart.zone)
        : p.cart.hitched && !p.cart.cargo
          ? "Outskirts"
          : "town";
    add("wagon", cart.title, "handcart", cart.goal, zone, {
      reward: cart.reward,
      action: cart.shop ? "map" : "build",
      plan: cart.shop ? undefined : "wagonshop",
    });
  }
  for (const person of pendingInvitations(p, t)) {
    const key = person.kind;
    const target = key.startsWith("visitor-")
      ? "settler"
      : key === "moss"
        ? "moss"
        : "meet" + key;
    const reward = (
      {
        flint: "flint",
        farm: "pip",
        reed: "reed",
        forge: "ember",
        moss: "moss",
      } as Record<string, QuestId>
    )[key];
    add(
      "invite-" + key,
      "Invite " + person.name,
      person.sprite,
      "Meet " + person.name + " with the required supplies and a free bed.",
      region(person.zone),
      {
        action: "map",
        hint: target as Goal["hint"],
        reward,
        steps: person.checks.map((c) => ({
          label: c.label,
          current: Math.min(c.current, c.needed),
          total: c.needed,
        })),
      },
    );
  }
  return all;
}
// Finished, or offered somewhere in the journal.
export const questSeen = (p: Player, items: Quest[], id: QuestId) =>
  Object.hasOwn(p.questHistory, id) || items.some((q) => q.goal.reward === id);
const tabs = ["Active", "Quest lines", "Completed", "Recruitment"];
export const book = {
  page: 0,
  chapter: 0,
  graph: true,
  id: undefined as QuestId | undefined,
};
export function questTools(items: Quest[], pin: string, key: string, showLine = true) {
  const q = items.find((item) => item.key === key);
  if (!q) return "";
  const c = q.goal.reward && chapterFor(q.goal.reward);
  // Someone the player has met, or a quest that is under way.
  const person = /^invite-(reed|moss|farm|forge|market|tower|flint)$/.exec(key)?.[1];
  const goal = person ? "person-" + person : q.goal.reward && "quest-" + q.goal.reward;
  return (
    '<div class="book-tools">' +
    (showLine && c
      ? '<button data-op="journalGraph:' +
        q.goal.reward +
        '">' +
        c.title +
        "</button>"
      : "") +
    '<button data-op="locate:' +
    q.key +
    '">Show on map</button><button class="track" data-op="track:' +
    q.key +
    '">' +
    (pin === q.key ? "Unpin quest" : "Track quest") +
    "</button>" +
    (goal ? '<button data-op="path:' + goal + '">Show the steps</button>' : "") +
    "</div>"
  );
}

export function fieldBook(
  p: Player,
  items: Quest[],
  active: string,
  people: string,
) {
  const done = questIds
    .filter((id) => Object.hasOwn(p.questHistory, id))
    .sort((a, b) => p.questHistory[b]! - p.questHistory[a]!);
  if (book.page === 1 && book.graph)
    return journalTabs(done.length, '<div class="journal-quest-map"></div>');
  function link(id: QuestId) {
    const a = items.find((q) => q.goal.reward === id);
    const complete = done.includes(id);
    const op = complete ? "record:" + id : a ? "openQuest:" + a.key : "";
    return (
      '<button class="record ' +
      (book.id === id ? "chosen" : "") +
      '" ' +
      (op ? 'data-op="' + op + '"' : "disabled") +
      ">" +
      (complete ? "✓ " : a ? "◆ " : "") +
      (op ? prize(id).title : "Undiscovered") +
      "</button>"
    );
  }
  function detail(id: QuestId) {
    const c = chapterFor(id),
      i = c.ids.indexOf(id),
      date = p.questHistory[id];
    return (
      '<div class="folio">' +
      art(c.art) +
      "<small>" +
      c.title +
      " · " +
      (i + 1) +
      " / " +
      c.ids.length +
      "</small><h3>" +
      prize(id).title +
      "</h3><p>" +
      c.steps[id] +
      '</p><div class="quest-entry"><b>✓ ' +
      (date === -1 ? "Previously completed" : "Completed") +
      "</b><small>" +
      (date === -1 ? "Historical record" : rewardText(id)) +
      "</small></div><h4>In this quest line</h4>" +
      c.ids
        .slice(Math.max(0, i - 1), i + 2)
        .map(link)
        .join("") +
      '<button data-op="journalGraph:' +
      id +
      '">View quest line</button></div>'
    );
  }
  const completed = book.id && done.includes(book.id) ? book.id : done[0];
  const chapter = chapters[book.chapter];
  const lineRows = chapter.ids
    .flatMap((id, i) => {
      const visible = (id: QuestId) => questSeen(p, items, id);
      if (visible(id)) return [link(id)];
      if (i && !visible(chapter.ids[i - 1])) return [];
      let count = 1;
      while (i + count < chapter.ids.length && !visible(chapter.ids[i + count]))
        count++;
      return [
        '<p class="unseen">' +
          count +
          " undiscovered " +
          (count === 1 ? "quest" : "quests") +
          "</p>",
      ];
    })
    .join("");
  const content = [
    active +
      people +
      (done.length
        ? '<h3>Latest completion</h3><button class="quest-entry" data-op="record:' +
          done[0] +
          '">' +
          prize(done[0]).title +
          "<small>" +
          (p.questHistory[done[0]] === -1
            ? "Previously completed"
            : rewardText(done[0])) +
          "</small></button>"
        : ""),
    '<div class="pages"><div>' +
      chapters
        .map(
          (c, i) =>
            '<button class="line ' +
            (i === book.chapter ? "chosen" : "") +
            '" data-op="chapter:' +
            i +
            '">' +
            art(c.art) +
            "<span>" +
            c.title +
            "</span><small>" +
            c.ids.filter((id) => done.includes(id)).length +
            "/" +
            c.ids.length +
            "</small></button>",
        )
        .join("") +
      '</div><div class="folio">' +
      art(chapter.art) +
      "<small>Chapter " +
      (book.chapter + 1) +
      "</small><h3>" +
      chapter.title +
      "</h3><p>" +
      chapter.story +
      "</p>" +
      lineRows +
      "</div></div>",
    done.length
      ? '<div class="pages"><div><input type="search" id="chronicle" placeholder="Find a completed quest" aria-label="Find a completed quest">' +
        done.map(link).join("") +
        '<p hidden id="no-match">No matching quests.</p></div>' +
        detail(completed) +
        "</div>"
      : "<p>Finish your first quest to begin your chronicle.</p>",
    people ||
      "<p>Meet travelers and visitors to learn what they need to join you.</p>",
  ];
  return journalTabs(done.length, content[book.page]);
}

function journalTabs(completed: number, content: string) {
  return (
    '<div class="book-tabs">' +
    tabs
      .map(
        (label, i) =>
          '<button data-op="book:' +
          i +
          '" class="' +
          (book.page === i ? "chosen" : "") +
          '">' +
          label +
          (i === 2 ? " · " + completed : "") +
          "</button>",
      )
      .join("") +
    '</div><div class="book-content">' +
    content +
    "</div>"
  );
}
