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
<script>${asset("../theme-init.mjs")}</script><style>${asset("viewer.css")}
${asset("timeline.css")}
${asset("experiment.css")}
${asset("sources.css")}
${asset("quests.css")}
${asset("social.css")}
${asset("desk.css")}</style></head>
<body><header><div class="row frame"><img width="46" height="46" alt="" src="${art["system:progression"]}"><h1>Amberstory <em>Mechanics Atlas</em></h1><small id="build"></small><button type="button" id="desk-open" data-desk="feedback" hidden>Feedback <small></small></button><label class="theme">Theme<select id="theme" aria-label="Theme"><option value="auto">Automatic</option><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
<button type="button" popovertarget="appearance-panel" aria-label="Appearance settings" title="Appearance settings">⚙</button></div>
<div id="appearance-panel" popover>
<strong>Appearance</strong>
<div id="theme-schedule">
  <label>Light starts <input id="theme-light" type="time" required></label>
  <label>Dark starts <input id="theme-dark" type="time" required></label>
  <span>Uses this device’s local time.</span>
</div>
<div role="alert" id="theme-error"></div><div id="theme-save" hidden>Storage unavailable. Applies to this tab only.</div>
<p>Now · <b id="theme-mode"></b></p>
<label><input id="theme-motion" type="checkbox"> Smooth transitions</label>
</div>
<nav id="views" class="row frame" aria-label="Views"></nav></header>
<main class="frame"><div id="tools"></div><div id="output"></div></main>
<footer class="frame">Generated from Amberstory · Artwork © <a href="https://github.com/ZacxDev/Amberstory">ZacxDev</a>, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · The atlas works offline. Source links open GitHub.</footer>
<script>${paceChanges.toString()}</script><script>${asset("experiment.js")}</script><script>${asset("desk-view.js")}</script><script>${asset("sources-view.js")}</script><script>${asset("quests-view.js")}</script><script>${asset("social-view.js")}</script><script>const snapshot=${data(snapshot)}, comparison=${data(diff)}, icons=${data(art)}, pictures=${data(small)};</script><script>${asset("timeline.js")}</script><script>${asset("viewer-client.js")}</script></body></html>`;
}
