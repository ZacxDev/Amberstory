import { settlementArt } from "./settlement";
import {monsterLevel} from "./night";
import {commerce} from "./market-ui";
import {daylightTicks} from "./clock";
import {growthTime} from "./resource-calendar";
import { stationReason } from "./gear";
import {
  nightVisitors,
  animals,
  artFor,
  beasts,
  dens,
  goodKeys,
  goods,
  partNames,
  patches,
  patchKeys,
  profession,
  projectKeys,
  projects,
  provinces,
  respawnSeconds,
  sources,
  specialties,
  type Good,
} from "./field-data";
import {
  animalPresent,
  availableGood,
  buyPrice,
  market,
  marketCycle,
  patternCost,
  postLabels,
  postSite,
  remembers,
  shelfSize,
} from "./regional";
import { setBonuses, setCounts, statNames } from "./gear";
import { art } from "./icons";
import { region, regions, valley, type Region } from "./geography";
import { dist, interactionReach, type World, type Player } from "./world";
import { atHome, space } from "./inventory";
import { currentContainer } from "./storage";
import "./field-guide.css";
export const guide = {
  zone: "town" as Region,
  page: 0,
  order: false,
  owned: false,
};
const btn = (op: string, title: string, disabled = false) =>
  '<button data-op="' +
  op +
  '" ' +
  (disabled ? "disabled" : "") +
  ">" +
  title +
  "</button>";
const pages = [
  "Wildlife",
  "Materials",
  "Sets",
  "Workshop",
  "Trade",
  "Settlement",
];
const tags = (p: Player, keys: readonly Good[]) =>
  [...new Set(keys)]
    .map((k) => {
      const n = keys.filter((key) => key === k).length,
        have = availableGood(p, k);
      return (
        '<span class="ec-cost ' +
        (have < n ? "missing" : "") +
        '">' +
        art(k) +
        goods[k] +
        " " +
        have +
        "/" +
        n +
        "</span>"
      );
    })
    .join("");
function card(
  pic: string,
  title: string,
  desc: string,
  actions = "",
  hidden = false,
) {
  return (
    '<article class="ec-card">' +
    (hidden ? '<i aria-hidden="true">?</i>' : art(pic)) +
    "<div><b>" +
    title +
    "</b><small>" +
    desc +
    "</small>" +
    actions +
    "</div></article>"
  );
}
function familiar(z: Region) {
  return ["Ridge", "Willowfen"].includes(z)
    ? []
    : z === "town"
      ? ["rabbit", "boar"]
      : z === "Outskirts"
        ? ["rabbit", "deer", "boar"]
        : ["rabbit", "deer"];
}
export function tally(p: Player, z: Region) {
  const species = [
    ...new Set([
      ...nightVisitors[z],
      ...familiar(z),
      ...animals.filter((a) => a.zone === z).map((a) => a.id),
      ...dens.filter((d) => d.zone === z).map((d) => d.id),
    ]),
  ];
  const count = (list: string[]) =>
    list.filter((k) => remembers(p, k)).length + "/" + list.length;
  const def = provinces[z];
  const pieces = def.pieces.filter((id) =>
    p.field.seen.includes(def.set + "." + id),
  ).length;
  return (
    "Species " +
    count(species) +
    " · Materials " +
    count(def.goods) +
    " · Set " +
    pieces +
    "/4"
  );
}
export function regionalMap(w: World, p: Player, z: Region) {
  const d = dens.find((d) => d.zone === z && d.rank === "guardian");
  return (
    '<p class="ec-info">' +
    tally(p, z) +
    (d
      ? "<br>" +
        postLabels[w.habitats.posts[z]?.stage ?? 0] +
        " · " +
        (remembers(p, "won-" + d.id)
          ? "Guardian defeated"
          : "Guardian " + (remembers(p, d.id) ? "located" : "unknown"))
      : "") +
    "</p>" +
    btn("natural:" + z, "Open field guide")
  );
}
export function naturePanel(w: World, p: Player) {
  const f = p.field,
    z = guide.zone,
    def = provinces[z],
    at = region(p.zone),
    home = atHome(p),
    hasStorage = !!currentContainer(p);
  const nav = (items: string[], op: string, active: number) =>
    '<div class="ec-nav">' +
    items
      .map(
        (s, i) =>
          '<button data-op="' +
          op +
          ":" +
          i +
          '" aria-pressed="' +
          (i === active) +
          '">' +
          s +
          "</button>",
      )
      .join("") +
    "</div>";
  const heading =
    '<div class="ec-title">' +
    art(z === "town" ? settlementArt(p) : valley[z].art) +
    "<div><strong>" +
    valley[z].name +
    "</strong><small>" +
    tally(p, z) +
    "</small></div>" +
    btn("fieldMap:" + z, "Map") +
    "</div>";
  const shelf =
    "<p>Regional goods travel in a separate satchel. At home, recipes use stored goods first. Each shelf holds " +
    shelfSize(p) +
    " of each kind.</p>" +
    btn("fieldStore", "Deposit all", !hasStorage) +
    " " +
    (f.shelves < 3
      ? btn("fieldShelf", "Expand · 8 wood + 2 planks", !hasStorage)
      : "") +
    (hasStorage
      ? ""
      : "<small>Open a town container, then choose Field satchel to deposit or expand.</small>");
  let content = "";
  if (guide.page === 0) {
    const list = animals.flatMap((a, i) => {
      if (a.zone !== z) return [];
      const known = remembers(p, a.id);
      return card(
        a.id,
        known ? a.name : "Undiscovered animal",
        known
          ? a.id === "bee" ? "Defensive · Pollinates flowers. Retreat from the hive to escape pursuit." : a.rare
            ? "Rare sighting · +10 XP on first observation"
            : a.hunt
              ? "Wild game · Click to hunt. Approach slowly or use a ranged weapon."
              : "Peaceful · Observe from nearby"
          : "Search the region to record this species.",
        known && (a.id === "bee" ? p.zone === p.name : p.zone === z)
          ? btn(
              a.id === "bee" ? "fieldWalk:patch:"+patchKeys.indexOf("honey") : "fieldWalk:wild:" + i,
              a.id === "bee" ? "Inspect hive" : a.hunt ? "Locate" : "Observe",
              !!w.habitats.due[z + "-" + i] || !animalPresent(w, i, p.zone),
            )
          : "",
        !known,
      );
    });
    for (const id of familiar(z)) {
      const known = remembers(p, id);
      list.unshift(
        card(
          id === "boar" ? id : id + "0",
          known ? id[0].toUpperCase() + id.slice(1) : "Undiscovered animal",
          known
            ? id === "boar"
              ? "Defensive · Hunt for hides or tame on a furnished farm."
              : id === "deer" ? "Timid · Bucks carry antlers. Click to hunt." : "Timid · Flees when startled. Click to hunt."
            : "Search the region to record this species.",
          "",
          !known,
        ),
      );
    }
    const shown = new Set();
    const monsters = dens.flatMap((d, i) => {
      if (d.zone !== z || shown.has(d.id)) return [];
      shown.add(d.id);
      const known = remembers(p, d.id),
        k = specialties[d.id];
      const left = (w.habitats.due[i] ?? 0) - w.t;
      return card(
        artFor(d.id),
        known
          ? beasts[d.id][0] + " · Lv " + monsterLevel({level:d.level,species:d.id},w.t)
          : d.rank === "guardian"
            ? "Regional guardian"
            : "Unknown creature",
        known
          ? d.rank +
              " · " +
              beasts[d.id][1] +
              " · " +
              beasts[d.id][2] +
              (k ? " Yields " + goods[k] + "." : "") +
              " " +
              (left > 0
                ? "Cleared · " + growthTime(left) + " remaining."
                : "Return interval " +
                  growthTime(respawnSeconds[d.rank] * 20) + ".")
          : d.rank === "guardian"
            ? def.clue
            : "Look beyond the main road.",
        known && p.zone === z
          ? btn("fieldWalk:den:" + i, "Approach habitat")
          : "",
        !known,
      );
    });
    const afterDark=nightVisitors[z].map(id=>{
      const known=remembers(p,id);
      return card(artFor(id),known?beasts[id][0]:"Unknown night visitor",known?beasts[id][1]+" · "+beasts[id][2]:"Explore after dusk.","",!known)
    }).join("");
    content =
      "<p>" +
      def.clue +
      '</p><div class="ec-grid">' +
      list.join("") +
      monsters.join("") +
      "</div>"+(afterDark?'<h3>Night visitors</h3><div class="ec-grid">'+afterDark+'</div>':"")+
      '<p>Nightglass × '+f.nightglass+' · Defeat night visitors and trade their shards at home.</p>'+
      btn("fieldNightglass:oil","1 shard → 2 oil",!home||f.nightglass<1)+btn("fieldNightglass:moonstone","3 shards → 1 moonstone",!home||f.nightglass<3);
  } else if (guide.page === 1) {
    const keys = goodKeys.filter((k) =>
      guide.owned ? f.pouch[k] || f.store[k] : def.goods.includes(k),
    );
    if (guide.order)
      keys.sort((a, b) => profession[a].localeCompare(profession[b]));
    content =
      btn(
        "fieldFilter",
        guide.owned ? "Show regional list" : "All owned materials",
      ) +
      " " +
      btn("fieldSort", guide.order ? "Sort by region" : "Sort by profession") +
      '<div class="ec-grid">' +
      keys
        .map((k) => {
          const patch = patches[k],
            origin = regions.find((r) => provinces[r].goods.includes(k))!;
          const uses: string[] = [
            provinces[origin].set,
            ...projectKeys
              .filter((id) => (projects[id][2] as readonly Good[]).includes(k))
              .map((id) => projects[id][0]),
          ];
          if (["silver", "iron", "resin"].includes(k)) uses.push("Reforging");
          const known = remembers(p, k);
          return card(
            k,
            known
              ? goods[k] +
                  " · " +
                  (f.pouch[k] ?? 0) +
                  " carried / " +
                  (f.store[k] ?? 0) +
                  " stored"
              : "Undiscovered · " + profession[k],
            (known
              ? profession[k] +
                " · " +
                valley[origin].name +
                " · " +
                uses.join(", ") +
                ". "
              : "") +
              (sources[k] ??
                "Find a " + profession[k].toLowerCase() + " patch."),
            patch && at === origin && !p.zone.includes("/") && (k !== "honey" || p.zone === p.name)
              ? btn(
                  "fieldWalk:patch:" + patchKeys.indexOf(k),
                  w.habitats.due["g:" + p.zone + ":" + k]
                    ? "Ready in "+growthTime(w.habitats.due["g:" + p.zone + ":" + k]-w.t)
                    : k==="honey" ? "Inspect hive" : "Walk and gather",
                  !!w.habitats.due["g:" + p.zone + ":" + k],
                )
              : "",
            !known,
          );
        })
        .join("") +
      "</div>" +
      (!keys.length ? "<p>Nothing collected yet.</p>" : "") +
      shelf;
  } else if (guide.page === 2) {
    const claim = f.offered.includes(z) && !f.claimed.includes(z),
      count = setCounts(p)[def.set] ?? 0;
    content =
      "<h3>" +
      def.set +
      " · " +
      count +
      " equipped</h3>" +
      setBonuses[def.set]
        .map(
          (b, i) =>
            '<span class="ec-cost">' +
            (2 + i * 2) +
            " pieces · " +
            ((p.knownSets[def.set] ?? 0) >= 2 + i * 2
              ? "+" +
                b.value +
                (b.stat === "armor" ? "" : "%") +
                " " +
                statNames[b.stat]
              : "Undiscovered bonus") +
            "</span>",
        )
        .join("") +
      "<p>" +
      (claim
        ? "Choose one rare reward."
        : f.claimed.includes(z)
          ? "Reward claimed."
          : def.reward + " Choose one rare piece on first completion.") +
      ' Tailor pieces at home.</p><div class="ec-grid">' +
      def.pieces
        .map((id, i) => {
          const cost = patternCost(z, i);
          return card(
            def.prefix + "-" + ["hat", "body", "gloves", "boots"][i],
            partNames[i] +
              " · Lv " +
              def.level +
              (remembers(p, def.set + "." + id) ? " · Collected" : ""),
            tags(p, cost),
            (claim
              ? btn("fieldClaim:" + z + ":" + i, "Choose reward", !space(p))
              : "") +
              " " +
              btn(
                "fieldCraft:" + z + ":" + i,
                "Tailor",
                !home ||
                  !space(p) ||
                  cost.some(
                    (k) =>
                      availableGood(p, k) < cost.filter((a) => a === k).length,
                  ),
              ),
          );
        })
        .join("") +
      "</div><h3>Reforge</h3><p>Enter Ember’s forge with an unlocked set piece in your pack. The forge must support the new level. Raise its level without replacing its rolls or sockets. Each level adds durability and every even level improves the base stat.</p>" +
      tags(p, ["iron", "silver", "resin"]) +
      p.bag
        .map((s, i) =>
          s?.gear?.set
            ? btn(
                "fieldReforge::" + i,
                s.gear.name +
                  " · Lv " +
                  s.gear.level +
                  (stationReason(p, "forge", s.gear.level + 1)
                    ? " · " + stationReason(p, "forge", s.gear.level + 1)
                    : ""),
                !home ||
                  !!stationReason(p, "forge", s.gear.level + 1),
              )
            : "",
        )
        .join(" ");
  } else if (guide.page === 3) {
    content =
      '<p>Make supplies and permanent equipment improvements at home. Use provisions and tonics in the field.</p><div class="ec-grid">' +
      projectKeys
        .map((k) => {
          const [name, desc, cost] = projects[k],
            n = f.crafted[k] ?? 0,
            consume = k === "tonic" || k === "provision";
          return card(
            k === "provision" ? "flour" : k === "stocks" ? "heartwood" : k,
            name + (n ? (consume ? " ×" + n : " · Active") : ""),
            desc + "<br>" + tags(p, cost),
            (!n || consume
              ? btn(
                  "fieldMake:" + k,
                  "Make",
                  !home || cost.some((g) => !availableGood(p, g)),
                )
              : "") + (consume && n ? btn("fieldUse:" + k, "Use") : ""),
          );
        })
        .join("") +
      "</div>";
  } else if (guide.page === 4) {
    const open = market(w),
      day = Math.floor(w.t / marketCycle),
      here = p.zone === "Crossroads";
    content =
      "<h3>King’s Crossing · " +
      (open ? "Market Day" : "Trade stalls") +
      "</h3><p>Deliver 3 wood and 3 food for 8 gold and two of each market material. One delivery per market. " +
      (open ? "Closes" : "Opens") +
      " in " +
      growthTime((open ? daylightTicks : marketCycle) - (w.t % marketCycle)) +
      ".</p>" +
      btn(
        "fieldContract",
        f.delivery === day ? "Delivered" : "Deliver supplies",
        !here || !open || f.delivery === day,
      ) +
      (open ? "<h3>Traveling merchant</h3>" : "<h3>Standing orders</h3><p>The merchant is away. Trade from the remaining stock until dawn.</p>")+
      commerce(w,p)+
      '<p>Merchants stock four of each discovered material per market cycle. Visit King’s Crossing to buy.</p><div class="ec-grid">' +
      goodKeys
        .filter((k) => remembers(p, k))
        .map((k) => {
          const n = 4 - (day === f.lastMarket ? (f.trade[k] ?? 0) : 0);
          return card(
            k,
            goods[k],
            n + " available · " + (f.pouch[k] ?? 0) + " carried",
            btn(
              "fieldBuy:" + k,
              "Buy · " + buyPrice(p, k) + " gold",
              !here || !n || p.gold < buyPrice(p, k),
            ),
          );
        })
        .join("") +
      "</div>";
  } else {
    const post = w.habitats.posts[z],
      stage = post?.stage ?? 0;
    content = dens.some((d) => d.zone === z)
      ? card(
          "waystation",
          postLabels[stage],
          "An outpost protects the central road. A patrol guards travelers. Settling stops ordinary monster and game replenishment throughout the region. Guardians remain in the wild.",
        ) +
        "<p>Welcome a resident at home, then bring supplies to the marker. Only the founding town can upgrade or abandon a post.</p>" +
        btn("fieldWalk:post", "Walk to site", p.zone !== z) +
        (stage < 3
          ? btn(
              "fieldPost::" + stage,
              [
                "Establish · 8 wood + 4 stone",
                "Hire patrol · 6 food + 10 gold",
                "Settle · guardian victory, 10 wood, 10 food + 20 gold",
              ][stage],
              p.zone !== z ||
                dist(p, postSite) > interactionReach ||
                (!!post && post.owner !== p.id),
            )
          : "") +
        (post?.owner === p.id
          ? btn(
              "removePost",
              "Abandon post",
              p.zone !== z || dist(p, postSite) > interactionReach,
            )
          : "")
      : "<p>The four wild regions can support a waystation. At home, a bed and an arrived resident stop wild animals from returning.</p>";
  }
  return (
    '<div class="ec-book">' +
    nav(pages, "fieldPage", guide.page) +
    ([0, 1, 2, 5].includes(guide.page)
      ? nav(
          regions.map((k) => valley[k].name),
          "fieldRegion",
          regions.indexOf(z),
        ) + heading
      : "") +
    content +
    "</div>"
  );
}
