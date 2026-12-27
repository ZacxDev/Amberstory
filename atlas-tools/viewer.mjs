// Inline all runtime resources. No fetch, CDN or local server is needed.
import { paceChanges } from "./history.mjs";
import { readFileSync } from "node:fs";
import { thumbs } from "./thumbs.js";
const asset = (file) => readFileSync(new URL(file, import.meta.url));
const artwork = {
  progression: "fieldbook",
  combat: "bronze-axe",
  night: "moonlamp",
  survival: "campfire",
  social: "house",
  companions: "fox",
  crafting: "bench",
  industry: "clay-furnace",
  town: "settlement-town",
  gathering: "basket",
  military: "tower",
  equipment: "bronze-body",
  terrain: "autumn-maple",
  travel: "trail-sign-Ridge",
  trade: "gold",
  wildlife: "bee",
  multiplayer: "house-0",
};
const data = (obj) => JSON.stringify(obj).replaceAll("<", "\\u003c");
export function render(snapshot, diff = null) {
  const art = Object.fromEntries(
    Object.entries(artwork).map(([id, file]) => [
      "system:" + id,
      "data:image/webp;base64," +
        asset("../public/art/" + file + ".webp").toString("base64"),
    ]),
  );
  // Only the sprites this snapshot names. Older snapshots name none.
  const trip = snapshot.claimJourney;
  const names = new Set(trip?.pictures ? [...Object.values(trip.pictures), ...trip.stops.map((s) => s.picture)] : []);
  const small = Object.fromEntries(Object.entries(thumbs).filter(([name]) => names.has(name))
    .map(([name, [, image]]) => [name, "data:image/webp;base64," + image]));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Amberstory · Mechanics Atlas</title>
<script>
(() => {
  const root = document.documentElement;
  let pref = "system";
  try { pref = localStorage.getItem("amberstory.atlas.theme") || pref; } catch {}
  const media = matchMedia("(prefers-color-scheme: dark)");
  root.dataset.theme = pref === "dark" || pref === "light" ? pref : "system";
  const apply = () => {
    root.dataset.mode = root.dataset.theme === "system" ? (media.matches ? "dark" : "light") : root.dataset.theme;
  };
  apply();
  media.addEventListener("change",apply);
  document.addEventListener("change",event=>{
    if(event.target.id!=="theme")return;
    root.dataset.theme=event.target.value;
    apply();
    try {localStorage.setItem("amberstory.atlas.theme",root.dataset.theme);} catch {}
  });
})();
</script><style>${asset("viewer.css")}
${asset("timeline.css")}
${asset("experiment.css")}
${asset("sources.css")}
${asset("quests.css")}
${asset("social.css")}
${asset("desk.css")}</style></head>
<body><header><div class="row frame"><img width="46" height="46" alt="" src="${art["system:progression"]}"><h1>Amberstory <em>Mechanics Atlas</em></h1><small id="build"></small><button type="button" id="desk-open" data-desk="feedback" hidden>Feedback <small></small></button><label class="theme">Theme<select id="theme" aria-label="Theme"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label></div><nav id="views" class="row frame" aria-label="Views"></nav></header>
<main class="frame"><div id="tools"></div><div id="output"></div></main>
<footer class="frame">Generated from Amberstory · Artwork © <a href="https://github.com/ZacxDev/Amberstory">ZacxDev</a>, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · The atlas works offline. Source links open GitHub.</footer>
<script>${paceChanges.toString()}</script><script>${asset("experiment.js")}</script><script>${asset("desk-view.js")}</script><script>${asset("sources-view.js")}</script><script>${asset("quests-view.js")}</script><script>${asset("social-view.js")}</script><script>const snapshot=${data(snapshot)}, comparison=${data(diff)}, icons=${data(art)}, pictures=${data(small)};</script><script>${asset("timeline.js")}</script><script>${asset("viewer-client.js")}</script></body></html>`;
}
