import { localHistory, clearHistory } from "./playtest-history";
import { inspectionButton } from "./terrain-inspector";
import { paintedName } from "./material-art";
import {timeText,dayTicks,hourTicks} from "./clock";
import {tick, note} from "./world";
import {campaignExplorer,campaignRun,type CampaignProgress} from "./campaign-playtest";
import type { QuestId } from "./quest-rewards";
import {drain} from "./feedback";
import { provinces } from "./field-data";
import { roomArt } from "./rooms";
import { catalog, itemsList, type Item } from "./equipment";
import { rarities, setNames, rollGear, type Rarity } from "./gear";
import { firstFree, space } from "./inventory";
import { gearStack, spawnTestChest } from "./treasure";
import {
  activeKey, exercise, finishedExercise,
  automaticPrefix,
  decodeRun,
  encodeRun,
  isScenario,
  milestones,
  namedPrefix,
  preset,
  protectActive,
  scenarios,
  scenarioGroups,
  speeds,
  type Run,
} from "./playtest";
import { icon } from "./icons";
import { FlaskConical, Pause, Play, StepForward, X, RotateCcw } from "lucide";
import "./playtest.css";

function readActive() {
  const saved = localStorage.getItem(activeKey);
  if (saved)
    try {
      return decodeRun(saved);
    } catch {
      return;
    }
}

let loadError="";
export async function startPlaytest(params: URLSearchParams) {
  if (!params.has("playtest") || params.has("room")) return;
  const key = params.get("playtest")!;
  // A preset link starts a new test. A refresh resumes this slot.
  if (key) {clearHistory();history.replaceState(null, "", "?playtest");}
  if (key==="worn-binding" || key==="preventive-binding" || key==="campaign") {
    try { return await campaignRun(key==="campaign"?params.get("step")??"before-gather_axe":key); }
    catch { loadError="Could not load that campaign checkpoint. The current test was kept."; }
  }
  if (key==="binding-practice")return preset("worn-binding");
  if (isScenario(key)) return preset(key);
  return readActive() ?? preset("fresh");
}

function button(label: string, action: () => void, cls = "") {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  b.className = cls;
  b.onclick = action;
  return b;
}

export function playtestMenu(
  run: Run | undefined,
  step: () => void,
  clearInput: () => void,
  redraw:()=>void,
  progress?:()=>CampaignProgress,
) {
  const box = document.createElement("dialog");
  box.id = "playtest-menu";
  box.setAttribute("aria-labelledby", "test-heading");
  box.innerHTML = `<h2 id="test-heading"><span>${icon(FlaskConical)} Playtest</span><button aria-label="Close playtest menu">${icon(X)}</button></h2>
    <p class="test-hint">Separate solo slot · Your campaign stays in its own save.</p>
    <div class="test-tabs" role="group" aria-label="Playtest type"></div>
    <div class="campaign-list"></div>
    <div class="test-controls"></div>
    <details class="test-loot" hidden><summary>Loot controls</summary></details>
    <div class="test-filter"><h3>Scenarios</h3><select aria-label="Scenario category"><option value="">All scenarios</option></select></div>
    <div class="test-presets"></div>
    <h3>Saved checkpoints</h3>
    <form><input aria-label="Checkpoint name" placeholder="Name this moment" required maxlength="48"><button>Save</button></form>
    <div class="test-files"></div>
    <div class="test-list"></div>
    <div class="test-message" role="status"></div>`;
  box.querySelector(".test-controls")!.after(inspectionButton(box));
  let opening = 0;
  box.onclose = () => {
    opening++;
    box.remove();
  };
  const find = (s: string) => box.querySelector<HTMLElement>(s)!;
  const message = (s: string) => (find(".test-message").textContent = s);
  const bar = document.createElement("div");
  bar.id = "playtest-bar";
  let switching = false;
  let storageError = false;
  let checked = false;
  function write(key: string, value: Run) {
    try {
      if (key === activeKey && !checked) {
        if (protectActive(localStorage))
          message("An earlier test could not be opened. A copy of it was kept.");
        checked = true;
      }
      const data=encodeRun(value);
      try { localStorage.setItem(key,data); }
      catch (error) {
        // A full browser store must always prioritize saves over the chart.
        if (!(error instanceof DOMException) || error.name !== "QuotaExceededError") throw error;
        clearHistory();
        localStorage.setItem(key,data);
      }
      if (storageError) {
        storageError = false;
        refreshBar();
      }
      return true;
    } catch {
      storageError = true;
      message("Could not save. Export a checkpoint or free browser storage.");
      refreshBar();
      return false;
    }
  }
  const historyLog = run ? localHistory(run.world,run.scenario) : undefined;
  function save() {
    if (run && !switching && write(activeKey, run)) historyLog?.save();
  }
  function load(value: Run) {
    if (switching || !write(activeKey, value)) return;
    clearHistory();
    switching = true;
    location.replace("?playtest");
  }
  function back() {
    if (
      run &&
      !write(activeKey, run) &&
      !confirm(
        "Playtest progress could not be saved. Return to your campaign anyway?",
      )
    )
      return;
    switching = true;
    location.replace(location.pathname);
  }
  function open() {
    if (box.open) return;
    clearInput();
    message(
      storageError ? "Storage full. Export your progress before leaving." : "",
    );
    refreshControls();
    list();
    selectCategory(category);
    document.body.append(box);
    box.showModal();
    box.scrollTop = 0;
  }
  box.onclick = (e) => {
    e.stopPropagation();
    if (e.target === box) {
      const r = box.getBoundingClientRect();
      if (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      )
        box.close();
    }
  };
  box.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === "F8") box.close();
  };
  find("h2 button").onclick = () => box.close();
  bar.onclick = (e) => e.stopPropagation();
  const toggle = () => {
    if (!run) return;
    run.paused = !run.paused;
    clearInput();
    refreshControls();
    refreshBar();
  };
  function runName(value:Run) {
    if(!value.origin)return scenarios[value.scenario][0];
    const {id,title}=value.origin;
    if(id==="worn-binding")return "Replace a binding";
    if(id==="preventive-binding")return "Preventative maintenance";
    return (id.startsWith("after-")?"After · ":"Before · ")+title;
  }
  let loading = false;
  async function launch(id:string,hash:string,towards?:QuestId){
    if(loading)return;
    loading=true;
    const caller=opening;
    message("Loading checkpoint…");
    try{
      const next=await campaignRun(id,hash,towards);
      if(box.open&&caller===opening)load(next);
    }catch{message("Could not open this version of the checkpoint. Reload the game to refresh the campaign list.");}
    finally{loading=false;}
  }
  function refreshBar() {
    if (!run) return;
    const title = button("", open);
    title.innerHTML = icon(FlaskConical);
    title.setAttribute("aria-label","Playtest menu (F8)");
    title.dataset.tip = storageError ? "Playtest · Save failed" : "Playtest menu (F8)";
    bar.classList.toggle("save-error",storageError);
    bar.replaceChildren(title);
  }
  function refreshControls() {
    const controls = find(".test-controls");
    controls.replaceChildren();
    if (!run) {
      const last = readActive();
      if (last)
        controls.append(
          button(
            "Resume · " + runName(last),
            () => load(last),
            "primary",
          ),
        );
      return;
    }
    const summary = document.createElement("strong");
    summary.textContent = runName(run) + " · "+timeText(run.world.t)+" · Tick " + run.world.t;
    const charts=document.createElement("a");
    charts.href="/atlas#/simulations/sim:timeline?run=local"; charts.target="_blank"; charts.rel="noopener"; charts.textContent="Playtest timeline ↗";charts.onclick=save;
    const restart = button("Restart", () => run.origin ? launch(run.origin.id,run.origin.sourceHash) : load(preset(run.scenario)));
    restart.insertAdjacentHTML("afterbegin", icon(RotateCcw));
    controls.append(summary, charts, restart, button("Return to main game", back));
    if(exercise(run))controls.append(button("Continue story",()=>{
      run.completed=true;
      save(); box.close(); redraw();
    }));
    const row = document.createElement("div");
    row.className = "test-clock";
    const advance = button("1 tick", () => {
      run.paused = true;
      step();
      if(!campaign.hidden)void refreshCampaign();
      refreshControls();
      refreshBar();
    });
    advance.insertAdjacentHTML("afterbegin", icon(StepForward));
    row.append(button(run.paused ? "Resume" : "Pause", toggle), advance);
    for (const rate of speeds) {
      const b = button(rate + "×", () => {
        run.speed = rate;
        refreshControls();
        refreshBar();
      });
      b.setAttribute("aria-pressed", String(run.speed === rate));
      row.append(b);
    }
    const tip = document.createElement("small");
    tip.textContent = run.paused
      ? "Paused · Step once or resume before closing."
      : "Time is held while this menu is open.";
    const jumps=document.createElement("div");jumps.className="test-clock";
 for(const [name,count] of [["1 hour",hourTicks],["Next dawn",dayTicks-run.world.t%dayTicks],["1 day",dayTicks]] as const){
 jumps.append(button(name,async()=>{
 run.paused=true;for(const b of controls.querySelectorAll("button"))b.disabled=true;const target=run.world.t+count;
 while(box.open&&run.world.t<target){
 if(document.querySelector("#atlas-dialog[open]")){await new Promise(r=>setTimeout(r,80));continue;}
 const chunk=Math.min(target-run.world.t,300);
 for(let n=0;n<chunk;n++){tick(run.world);historyLog?.observe();drain(run.world)}
 summary.textContent="Advancing · "+timeText(run.world.t);
 await new Promise(r=>setTimeout(r,0));
 }
 redraw();refreshBar();save();refreshControls();if(!campaign.hidden)void refreshCampaign();
 }));
 }
 controls.append(row, tip,jumps);
  }
  if (run) {
    const tools = find(".test-loot");
    tools.hidden = false;
    const p = run.world.players[0];
    const row = document.createElement("div");
    function select(
      label: string,
      options: readonly string[],
      display = (s: string) => s,
    ) {
      const input = document.createElement("select");
      input.setAttribute("aria-label", label);
      for (const value of options) input.add(new Option(display(value), value));
      row.append(input);
      return input;
    }
    const item = select(
      "Base item",
      itemsList.filter((id) => id !== "wardenPin"),
      (s) => catalog[s as Item].name,
    );
    item.value = "spear";
    const rarity = select("Rarity", rarities);
    rarity.value = "rare";
    const type = select("Special property", [
      "Standard",
      "Unique",
      ...setNames,
    ]);
    const level = document.createElement("input");
    level.type = "number";
    level.min = "1";
    level.max = "100";
    level.value = "5";
    level.setAttribute("aria-label", "Item level");
    row.append("Lv", level);
    const info = document.createElement("small");
    info.textContent =
      "Generate gear in this playtest only. Equip requirements still apply.";
    const generate = (fullSet: boolean) => {
      const set = setNames.find((n) => n === type.value);
      if (fullSet && !set) {
        info.textContent = "Choose a named set first.";
        return;
      }
      const ids: Item[] = fullSet
        ? Object.values(provinces).find((a) => a.set === set)!.pieces
        : [item.value as Item];
      const n = level.valueAsNumber;
      if (!Number.isInteger(n) || n < 1 || n > 100) {
        info.textContent = "Choose an item level from 1 to 100.";
        return;
      }
      if (space(p) < ids.length) {
        info.textContent = "Free space in your pack.";
        return;
      }
      for (const id of ids) {
        const g = rollGear(p, n, rarity.value as Rarity, "Playtest", {
          id,
          set,
          unique: type.value === "Unique",
        });
        p.bag[firstFree(p)] = gearStack(g);
      }
      save();
      info.textContent =
        "Added " +
        ids.length +
        " item" +
        (ids.length > 1 ? "s" : "") +
        " to your pack. Press I to inspect.";
    };
    row.append(
      button("Add item", () => generate(false)),
      button("Add four-piece set", () => generate(true)),
      button("Spawn chest", () => {
        info.textContent = spawnTestChest(run.world);
        save();
      }),
    );
    tools.append(row, info);
    document.querySelector("header .screen-actions")!.prepend(bar);
    refreshBar();
  }
  const filter = box.querySelector<HTMLSelectElement>(".test-filter select")!;
  const groups = Object.entries(scenarioGroups);
  const stress = new Set<string>(["fall-near","fall-away","fall-all","night-watch","last-stand","large","hunger","breach","raid","crowded-sites","exhaustion","busy-day"]);
  const categories = ["Campaign","Feature tests","Stress tests"] as const;
  type Category = typeof categories[number];
  let category:Category = !run || run.origin || run.scenario==="fresh" ? "Campaign" : stress.has(run.scenario)?"Stress tests":"Feature tests";
  const campaign = find(".campaign-list");
  const refreshCampaign = campaignExplorer(
    campaign,
    launch,
    () => progress?.() ?? (run ? { player: run.world.players[0] } : undefined),
    () => {
      const target = find(".test-controls").querySelector("button") ?? find(".terrain-toggle");
      target.scrollIntoView({ block: "start" });
      target.focus({ preventScroll: true });
    },
  );
  const tabs = find(".test-tabs");
  for(const name of categories) tabs.append(button(name,()=>selectCategory(name)));
  function selectCategory(next:Category) {
    category=next;
    for(const b of tabs.querySelectorAll("button")) b.setAttribute("aria-pressed",String(b.textContent===next));
    const story=category==="Campaign";
    campaign.hidden=!story;
    find(".test-filter").hidden=story;
    find(".test-presets").hidden=story;
    box.classList.toggle("campaign-open",story);
    if(story){
      void refreshCampaign();
      return;
    }
    filter.replaceChildren(new Option("All scenarios",""));
    for(const [name,keys] of groups){
      const count=keys.filter(k=>stress.has(k)===(category==="Stress tests")).length;
      if(count)filter.add(new Option(name+" ("+count+")",name));
    }
    listPresets();
  }
  const listPresets = () => {
    const grid = find(".test-presets");
    grid.replaceChildren();
    for (const [group, keys] of groups) {
      if (filter.value && group !== filter.value) continue;
      const entries=keys.filter(k=>stress.has(k)===(category==="Stress tests"));
      if (!entries.length)continue;
      const heading = document.createElement("h4");
      heading.textContent = group;
      grid.append(heading);
      for (const key of entries) {
        const [name, tip, sprite] = scenarios[key];
        const b = button("", () => load(preset(key)));
        b.dataset.scenario = key;
        b.innerHTML = `<img alt="" src="/art/${paintedName(roomArt(sprite))}.webp"><span><b>${key==="worn-binding"?"Binding practice":name}</b><small>${tip}</small></span>`;
        if (key === (run?.scenario ?? "fresh")) b.classList.add("featured");
        grid.append(b);
      }
    }
  };
  filter.onchange = listPresets;
  if(loadError)setTimeout(()=>{ open(); message(loadError); },0);
  const form = box.querySelector("form")!;
  const input = form.querySelector("input")!;
  form.hidden = !run;
  form.onsubmit = (e) => {
    e.preventDefault();
    const name = input.value.trim();
    if (!name || !run) return message("Enter a checkpoint name.");
    const key = namedPrefix + name;
    if (
      localStorage.getItem(key) &&
      !confirm("Replace checkpoint “" + name + "”?")
    )
      return;
    if (write(key, run)) {
      input.value = "";
      list();
      message("Saved “" + name + "”.");
    }
  };
  function list() {
    const rows = find(".test-list");
    rows.replaceChildren();
    const keys = Object.keys(localStorage)
      .filter((k) => k.startsWith(namedPrefix) || k.startsWith(automaticPrefix))
      .sort();
    for (const key of keys) {
      const auto = key.startsWith(automaticPrefix);
      const name = key.slice((auto ? automaticPrefix : namedPrefix).length);
      const line = document.createElement("div");
      const text = document.createElement("span");
      text.textContent = (auto ? "Auto · " : "") + name;
      line.append(
        text,
        button("Load", () => {
          try {
            const saved = decodeRun(localStorage.getItem(key)!);
            saved.paused = true;
            load(saved);
          } catch {
            message("This checkpoint cannot be loaded.");
          }
        }),
        button("Delete", () => {
          if (confirm("Delete “" + name + "”?")) {
            localStorage.removeItem(key);
            list();
          }
        }),
      );
      rows.append(line);
    }
    if (!keys.length)
      rows.textContent =
        "Major milestones are saved automatically during playtests.";
  }
  const files = find(".test-files");
  if (run)
    files.append(
      button("Export current", () => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([encodeRun(run)], { type: "application/json" }),
        );
        a.download = run.scenario + "-" + run.world.t + ".json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }),
    );
  const picker = document.createElement("input");
  picker.type = "file";
  picker.accept = ".json";
  picker.hidden = true;
  picker.onchange = async () => {
    const file = picker.files?.[0];
    if (!file) return;
    picker.value = "";
    try {
      if (file.size > 2_000_000) throw Error();
      const saved = decodeRun(await file.text());
      saved.paused = true;
      const base =
        namedPrefix +
        "Imported · " +
        file.name.replace(/\.json$/i, "").slice(0, 48);
      let key = base;
      for (let i = 2; localStorage.getItem(key) !== null; i++)
        key = base + " (" + i + ")";
      if (write(key, saved)) {
        list();
        message(
          "Imported " +
            runName(saved) +
            " at tick " +
            saved.world.t +
            ". Select Load to play.",
        );
      }
    } catch {
      message("Could not import. Choose an exported playtest JSON file.");
    }
  };
  files.append(
    button("Import checkpoint", () => picker.click()),
    picker,
  );
  let previous = run && milestones(run.world);
  function observe() {
    if (!run || !previous || switching) return;
    historyLog?.observe();
    if(!run.completed && finishedExercise(run)){
      run.completed=true;
      note(run.world,run.world.players[0],"Playtest complete · Your adventure continues");
      save();
    }
    const next = milestones(run.world);
    for (const name of Object.keys(next) as (keyof typeof next)[]) {
      if (next[name] && !previous[name]) write(automaticPrefix + name, run);
    }
    previous = next;
  }
  return {
    open,
    save,
    observe,
    get held() {
      return switching || box.open;
    },
  };
}
