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
  for (const [, file] of Object.values(snapshot.rivalSupplies ?? {})) {
    if (!/^[a-zA-Z0-9_-]+$/.test(file)) throw Error("Invalid supply artwork");
    small[file] ??= "data:image/webp;base64," + (thumbs[file]?.[1] ?? asset("../public/art/" + file + ".webp").toString("base64"));
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Amberstory · Mechanics Atlas</title>
<script>${asset("../theme-init.mjs")}</script><style>${styles()}</style></head>
<body>${shell(art["system:progression"])}
<script type="application/json" id="atlas-data">${data({snapshot,comparison:diff,icons:art,pictures:small})}</script>
<script>const {snapshot,comparison,icons,pictures}=JSON.parse(document.getElementById("atlas-data").textContent);</script>
<script>${scripts()}</script></body></html>`;
}
const styles = () => `${asset("viewer.css")}
${asset("timeline.css")}
${asset("rivals-view.css")}
${asset("experiment.css")}
${asset("sources.css")}
${asset("quests.css")}
${asset("social.css")}
${asset("desk.css")}`;
const shell = (icon) => `<header><div class="row frame"><img width="46" height="46" alt="" src="${icon}"><h1>Amberstory <em>Mechanics Atlas</em></h1><small id="build"></small><button type="button" id="desk-open" data-desk="feedback" hidden>Feedback <small></small></button><label class="theme">Theme<select id="theme" aria-label="Theme"><option value="auto">Automatic</option><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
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
`;
function scripts(){
  return [paceChanges.toString(),...["experiment","desk-view","sources-view","quests-view","social-view","timeline","rival-dashboard","rivals-view","diagram-camera","viewer-client"].map(name=>asset(name+".js"))].join("\n;\n");
}

// A separate same-origin script for the dialog. No code or markup from
// the fetched report is executed. The standalone report stays offline.
export function embeddedClient() {
  return `"use strict";
${asset("../theme-init.mjs")}
(async()=>{
 const frame=window.frameElement;
 if(!frame || !frame.matches("iframe[data-amber-atlas]")) return;
 const styles=document.createElement("style");
 styles.textContent=${data(styles())};
 document.head.append(styles);
 try{
   const index=await fetch("/atlas/index.json",{mode:"same-origin",redirect:"error"}).catch(()=>null);
   async function fallback(){
   const res=await fetch("/atlas",{mode:"same-origin",redirect:"error",cache:"no-store"});
   if(!res.ok)throw Error("Atlas unavailable");
   const html=await res.text(), start='<script type="application/json" id="atlas-data">';
   const i=html.indexOf(start),end=html.indexOf("</script>",i);
   if(i<0 || end<0)throw Error("Atlas unavailable");
   return JSON.parse(html.slice(i+start.length,end));
   }
   const {snapshot,comparison,icons,pictures}=index?.ok && index.headers.get("content-type")?.includes("application/json") ? await index.json() : await fallback();
   document.body.innerHTML=${data(shell("/art/fieldbook.webp"))};
   document.dispatchEvent(new Event("amberstory:display"));
   ${asset("embed-navigation.js")}
   ${scripts()}
 }catch(error){
   document.body.textContent="The Atlas is unavailable. Try again after it finishes building.";

 }
})();`;
}
