import {rivalIntent} from "./rivals.ts";
// Frames are ordered by the WebSocket. The first frame and periodic baselines
// carry the whole view. Between them, update only changed fields by path.
import type { World } from "./world.ts";
type Path = (string | number)[];
export type Patch = [Path, unknown?][];
const safe = (key: string | number) =>
  key !== "__proto__" && key !== "constructor" && key !== "prototype";
const compound = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object";

export function worldPatch(before: unknown, after: unknown) {
  const patch: Patch = [];
  function diff(a: unknown, b: unknown, path: Path) {
    if (a === b) return;
    if (!compound(a) || !compound(b) || Array.isArray(a) !== Array.isArray(b)) {
      patch.push([path, b]);
      return;
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      for (let i = 0; i < b.length; i++) diff(a[i], b[i], [...path, i]);
      if (a.length > b.length) patch.push([[...path, "length"], b.length]);
      return;
    }
    for (const key of Object.keys(a))
      if (!Object.hasOwn(b, key) && safe(key)) patch.push([[...path, key]]);
    for (const key of Object.keys(b))
      if (safe(key)) diff(a[key], b[key], [...path, key]);
  }
  diff(before, after, []);
  return patch;
}

export function applyWorldPatch(previous: World, patch: Patch): World {
  // Only copy touched ancestors so old snapshots remain usable for animation.
  const copied = new WeakSet<object>();
  function clone(v: any): any {
    if (!compound(v)) throw Error("Invalid world update");
    if (copied.has(v)) return v;
    const copy = Array.isArray(v) ? v.slice() : { ...v };
    copied.add(copy);
    return copy;
  }
  const next = clone(previous);
  for (const entry of patch) {
    const [path, value] = entry;
    if (!path.length || !path.every(safe))
      throw Error("Invalid world update path");
    let parent = next;
    for (let i = 0; i < path.length - 1; i++) {
      const k = path[i];
      if (!Object.hasOwn(parent, k)) throw Error("Missing world update path");
      parent = parent[k] = clone(parent[k]);
    }
    const key = path[path.length - 1];
    if (entry.length === 1) delete parent[key];
    else parent[key] = value;
  }
  return next;
}

import { publicAppearance } from "./player-appearance.ts";
import {socialView} from "./social.ts";
import {projectDiplomacy} from "./diplomacy.ts";
export function viewFor(w: World, id: number) {
  return {
    ...w,
    social:socialView(w,id),diplomacy:projectDiplomacy(w,id),
    publicWorks: {
      ...w.publicWorks,
      sites: w.publicWorks.sites.map(s => s.owner === id ? s : { ...s, stock: {} }),
    },
    commerce: {
      ...w.commerce,
      stalls: w.commerce.stalls.map(store =>
        w.publicWorks.sites.some(s=>s.id===store.id && s.owner===id)
          ? store : { ...store, gold: 0 }),
    },
    throws: w.throws.filter(d=>d.owner===id),
    drops: w.drops.filter((d) => d.owner === undefined || d.owner === id),
    players: w.players.map((p) =>
      p.id === id
        ? p
        : {
            ...p,
            ...(p.bot ? {rivalView:rivalIntent(p)} : {}),
            activePerson:"",
            rescue: undefined,
            pathUndo: undefined,
            rubble: p.rubble.map(({kind,x,y,level,uid,flip,raidDamage})=>({kind,x,y,level,uid,flip,raidDamage})),
            buildings: p.buildings.map(({workItem,workOrigin,...site})=>{
              // A pending supply request reveals the owner's pack contents.
              const st = site.industry;
              if (!st?.queue[0]?.load?.ask) return site;
              return {...site,industry:{...st,queue:st.queue.map(o=>o.load?.ask
                ? {...o,load:{...o.load,ask:undefined}} : o)}};
            }),
            fields:{...p.fields,savedSoil:undefined,queue:[],progress:0,seeds:{barley:0,peas:0,flax:0},hoe:0,compost:0},
            pantry: {pack:[],shelf:[]},
            bag: [],
            gearChest: [],
            bins: {},
            pending: {},
            storage: {},
            armory: [],
            lootSeed: 0,
            notice: "",
            openChest: "",
            openStorage: "",
            founder:p.founder?{...p.founder,packedMeat:undefined,packedMeals:undefined,personal:[],body:undefined,visualGear:publicAppearance(p,p.founder)}:undefined,
            residents: p.residents.map((r) => ({
              ...r, packedMeat:undefined,packedMeals:undefined, personal: [],body:undefined,visualGear:publicAppearance(p,r),
              ...(r.companion ? {companion:{mode:r.companion.mode}} : {}),
            })),
          },
    ),
  };
}
