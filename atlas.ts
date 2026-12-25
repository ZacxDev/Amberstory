import {publicAsset,publicTitle} from "./public-works";
import { workCrew } from "./residents";
import { settlementArt } from "./settlement";
import { isMineOre, surveyedVeins } from "./mining";
import { growthTime } from "./resource-calendar";
import { visibleRegions } from "./fog";
import { dens, beasts } from "./field-data";
import { postSite, postLabels, remembers } from "./regional";
import { art, icon } from "./icons";
import { MapPin, Flag, Navigation, ScrollText } from "lucide";
import { bridgeOpen, valley, regions, region, route, type Region } from "./geography";
import { residentPortrait } from "./resident-ui";
import { locations, treasures } from "./treasure";
import { contacts } from "./rooms";
import { metContact } from "./recruitment";
import type { Player, World, Point } from "./world";
import type { Quest } from "./field-book";
export const atlas = {
  selected: "town" as Region,
  waypoint: undefined as Region | undefined,
  zoom: 1,
  pins: [] as Region[],
};
export function atlasPanel(w: World, p: Player, quest: Quest, extras: string) {
  const here = region(p.zone),
    visible = visibleRegions(p),
    known = (id: Region) => visible.includes(id),
    to = known(atlas.selected) ? atlas.selected : here,
    area = valley[to];
  const path = route(here, to, visible,w);
  const at = (key: Region, pt?: Point) => {
    const { x, y } = valley[key];
    return (
      "left:" +
      (x + (pt ? Math.round(pt.x / 90) : 0)) +
      "%;top:" +
      (y + (pt ? Math.round(pt.y / 85) : 0)) +
      "%"
    );
  };
  const badge = (
    id: Region,
    body: string,
    title: string,
    pt: Point,
    item: string,
  ) =>
    '<span class="atlas-badge" style="' +
    at(id, pt) +
    // Keep the player arrow visible even directly above a surveyed seam.
    (isMineOre(item)
      ? ";margin-left:" +
        Math.sign(pt.x) * 36 +
        "px;--side:" +
        (item === "tinOre" ? 0.6 : -0.6)
      : pt.y < 0
        ? ";--side:-1"
        : "") +
    '" title="' +
    title +
    '" aria-label="' +
    title +
    '">' +
    body +
    "</span>";
  const marks: string[] = [];
  const facts: string[] = [];
  const landmark = (
    id: Region,
    item: string,
    name: string,
    pt: Point,
    coordinates = true,
  ) => {
    if (!known(id)) return;
    const image = item.startsWith("npc") ? residentPortrait(item) : art(item);
    marks.push(badge(id, image, name, pt, item));
    if (to === id)
      facts.push(
        '<div class="map-fact">' +
          image +
          name +
          (coordinates
            ? " · " + Math.round(pt.x) + ", " + Math.round(pt.y)
            : "") +
          "</div>",
      );
  };
  for (const d of dens) {
    if (d.rank === "guardian" && remembers(p, d.id))
      landmark(
        d.zone,
        d.id,
        beasts[d.id][0] + (w.habitats.due[dens.indexOf(d)] ? " · Cleared" : ""),
        d,
        false,
      );
  }
  for (const z of regions) {
    const post = w.habitats.posts[z];
    if (post)
      landmark(z, "waystation", postLabels[post.stage], postSite, false);
  }
  w.players.forEach((a, i) =>
    landmark(
      "town",
      settlementArt(a),
      a.name + (a === p ? " · Your settlement" : ""),
      { x: i % 2 ? 825 : -825, y: i < 2 ? -220 : 220 },
      false,
    ),
  );
  for(const site of w.publicWorks.sites){
    if(site.owner!==p.id && (region(site.zone)==="town"||!["stall","bridge"].includes(site.kind)))continue;
    landmark(region(site.zone), publicAsset[site.kind],
      publicTitle[site.kind]+(site.rubble?" · Ruined":!site.built?" · In progress":" · "+site.hp+"/"+site.maxHP+" HP"),site);
  }
  if (p.cart.built && !p.cart.hitched)
    landmark(
      region(p.cart.zone),
      "handcart",
      p.cart.cargo ? "Loaded cart" : "Parked cart",
      p.cart,
    );
  for (const r of workCrew(p))
    if (r.escort||r.fallen)
      landmark(
        region(r.escort?.zone??p.name),
        r.hp ? "kit-arrows" : "mushroom",
        r.name + (r.hp ? " · "+(r.assignment?r.status:"Walking") : " · Downed"),
        r,
      );
  for (const c of w.chests)
    if (
      known(region(c.zone)) &&
      (c.open || p.discoveries.includes("landmark." + c.key))
    )
      landmark(
        region(c.zone),
        c.open ? "trail-ajar" : "trail-closed",
        c.label,
        c,
      );
  for (const id of regions) {
    if (!known(id) || id === "town") continue;
    for (const f of treasures({ ...p, roomId: 0, zone: id }, w)) {
      if (
        (f.kind === "camp" || f.kind === "cache") &&
        (p.discoveries.includes("landmark." + f.key) || p.opened[f.key])
      )
        landmark(id, f.art, f.label, f);
    }
    for (const n of contacts)
      if (
        n.zone === id &&
        metContact(p, n.kind) &&
        !p.recruits.includes(n.kind) &&
        !p.specialists.includes(n.kind)
      )
        landmark(id, n.sprite, n.name, n);
  }
  if (known("Willowfen")) {
    for (const { next, available, count } of surveyedVeins(p, w.nodes)) {
      const label =
        next.kind === "tinOre"
          ? "Tin"
          : next.level > 1
            ? "Rich copper"
            : "Copper";
      const stock = available
        ? available + "/" + count + " ready"
        : "Returns in " + growthTime(next.ready - w.t);
      landmark("Willowfen", next.kind, label + " · " + stock, next);
    }
  }
  const all = locations.filter((f) => f.zone === to);
  const visited = all.filter(
    (f) =>
      p.discoveries.includes("landmark." + f.key) ||
      p.opened[f.key] ||
      w.chests.some((c) => c.key === f.key && c.open),
  ).length;
  const buttons = visible
    .map(
      (id) =>
        '<button data-op="region:' +
        id +
        '" aria-pressed="' +
        (id === to) +
        '" class="map-label ' +
        (id === here ? "here" : "") +
        '" style="' +
        at(id) +
        '">' +
        (atlas.pins.includes(id) ? icon(MapPin) : "") +
        (quest.zone === id ? icon(ScrollText) : "") +
        (atlas.waypoint === id ? icon(Flag) : "") +
        valley[id].name +
        "</button>",
    )
    .join("");
  // Route strokes follow the bends at the three painted junctions.
  const line = path
    .map((id, i) => {
      const previous = valley[path[i - 1]],
        now = valley[id];
      if (!previous) return [now.x, now.y].join(",");
      if (previous.y === now.y)
        return "45," + (now.y - 4) + " " + now.x + "," + now.y;
      const side = now.x < 50 ? 42 : 60;
      return (
        side +
        "," +
        (previous.y + (now.y - previous.y) * 0.25) +
        " " +
        side +
        "," +
        (previous.y + (now.y - previous.y) * 0.75) +
        " " +
        now.x +
        "," +
        now.y
      );
    })
    .join(" ");
  return (
    '<div class="map-layout"><div><div class="map-tools"><strong>Maplevale</strong><button data-op="zoomMap:out" aria-label="Zoom out">−</button><button data-op="zoomMap:reset">' +
    Math.round(atlas.zoom * 100) +
    '%</button><button data-op="zoomMap:in" aria-label="Zoom in">+</button></div><div class="viewport"><div class="painting" style="width:' +
    atlas.zoom * 100 +
    '%"><svg class="road" viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="' +
    line +
    '"/><polyline points="' +
    line +
    '"/></svg>' +
    (visible.length === regions.length
      ? ""
      : '<canvas class="valley-fog" aria-hidden="true" width="768" height="512" data-view="' +
        visible.join("-") +
        '"></canvas>') +
    marks.join("") +
    buttons +
    '<span class="you" aria-label="You are here" style="' +
    at(here, p.roomId ? undefined : p) +
    '">' +
    icon(Navigation) +
    '</span></div></div><div class="map-key">' +
    icon(Navigation) +
    " You · " +
    valley[here].name +
    icon(ScrollText) +
    " Quest " +
    icon(Flag) +
    ' Waypoint</div></div><div class="gazette">' +
    art(to === "town" ? settlementArt(p) : area.art) +
    "<small>" +
    (known(to) ? "Discovered" : "Unexplored") +
    " · " +
    (area.level === "Trade hub" ? "" : "Lv ") +
    area.level +
    "</small><h3>" +
    area.name +
    "</h3><p>" +
    area.text +
    (to==="Crossroads"||to==="Willowfen"&&known("Crossroads") ? (bridgeOpen(w)?" · Southern bridge open":" · Southern bridge unfinished. Build it at King’s Crossing or travel via Home Vale."):"") +
    "</p>" +
    (to === quest.zone ? "<b>◆ " + quest.goal.title + "</b>" : "") +
    '<div class="map-actions">' +
    (path.length > 1 && atlas.waypoint !== to
      ? '<button class="track" data-op="waypoint:' +
        to +
        '">Set waypoint</button>'
      : "") +
    '<button data-op="pinMap:' +
    to +
    '">' +
    (atlas.pins.includes(to) ? "Remove pin" : "Pin region") +
    "</button></div>" +
    (path.length > 1
      ? "<h4>" +
        (atlas.waypoint === to ? "Following" : "Preview") +
        "</h4>" +
        path.map((k) => valley[k].name).join(" → ")
      : "") +
    (atlas.waypoint && known(atlas.waypoint)
      ? '<button data-op="clearRoute">Clear waypoint · ' +
        valley[atlas.waypoint].name +
        "</button>"
      : "") +
    (known(to) && all.length
      ? "<h4>Landmarks · " + visited + " / " + all.length + "</h4>"
      : "") +
    (visible.length < regions.length
      ? "<p>Follow trails on foot to reveal more of Maplevale.</p>"
      : "") +
    facts.join("") +
    extras +
    "</div></div>"
  );
}
export function atlasGestures(root: HTMLElement) {
  let start:
    | { x: number; y: number; left: number; top: number; box: HTMLElement }
    | undefined;
  root.addEventListener("pointerdown", (e) => {
    const box = (e.target as Element).closest<HTMLElement>(".viewport");
    if (
      !box ||
      e.pointerType === "touch" ||
      (e.target as Element).closest("button")
    )
      return;
    box.setPointerCapture(e.pointerId);
    start = {
      x: e.clientX,
      y: e.clientY,
      left: box.scrollLeft,
      top: box.scrollTop,
      box,
    };
  });
  root.addEventListener("pointermove", (e) => {
    if (start && e.buttons)
      start.box.scrollTo(
        start.left + start.x - e.clientX,
        start.top + start.y - e.clientY,
      );
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    root.addEventListener(event, () => (start = undefined));
}
