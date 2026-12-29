import {rivalStudy,shortage} from "./rival-study.ts";
import {timeline} from "../playtest-history.ts";
import {dayTicks} from "../clock.ts";
import {Autoplayer,freshSolo} from "./autoplay.ts";
// The long simulations behind a report. Each starts its own world from a fixed
// seed and returns plain data, so they can run side by side in any order.
// ATLAS_JOBS is how many to run at once. The default of one keeps a build in
// the background from slowing the game or anything else on the computer.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { deserialize, serialize } from "node:v8";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { campaign, delegator } from "./campaign.ts";
import { playstyles, profiles } from "./playstyles.ts";
import { preparedStudy, townStudy } from "./town-study.ts";

function automatic(){
 const w=freshSolo(5174), record=timeline(w,"automatic");
 class ObservedPlayer extends Autoplayer {
   tick(){super.tick();record.observe();}
 }
 const outcome=new ObservedPlayer(w,12*dayTicks).finish();
 if(outcome.stop || outcome.missing.length) throw Error("Incomplete Atlas playthrough: "+JSON.stringify(outcome.stop));
 return {...record.read(),quests:outcome.quests,plans:outcome.plans.length,regions:outcome.regions.length,outposts:outcome.outposts.length,deaths:outcome.deaths.length};
}
const studies = { rivals:()=>[shortage(),...rivalStudy()], automatic,campaign, town: townStudy, prepared: preparedStudy, delegator };
// The campaign already plays the baseline.
for (const { id, scope } of profiles)
  if (scope !== "baseline") studies["style:" + id] = () => playstyles(undefined, id)[0];

export async function seeded(work) {
  const original = Math.random;
  Math.random = () => {
    throw Error("Use a fixed seed in atlas probes");
  };
  try {
    return await work();
  } finally {
    Math.random = original;
  }
}

const inWorker = (name) =>
  new Promise((done, fail) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { study: name } });
    worker.once("message", done);
    worker.once("error", fail);
    worker.once("exit", (code) => fail(Error(`Study ${name} ended early with code ${code}`)));
  });

// CI names a file in ATLAS_STUDIES to keep the results. It hands the file back
// only if none of inputs.mjs changed.
export async function runStudies(
  jobs = Number(process.env.ATLAS_JOBS ?? 1),
  kept = process.env.ATLAS_STUDIES,
) {
  if (kept && existsSync(kept)) return deserialize(readFileSync(kept));
  if (!Number.isInteger(jobs) || jobs < 1) throw Error("ATLAS_JOBS must be a whole number from 1");
  // Longest first, so none of them is left to run alone at the end.
  const names = Object.keys(studies),
    results = {};
  const next = async () => {
    for (let name = names.shift(); name; name = names.shift())
      results[name] = jobs > 1 ? await inWorker(name) : await seeded(studies[name]);
  };
  await Promise.all(Array.from({ length: jobs }, next));
  if (kept) {
    mkdirSync(dirname(kept), { recursive: true });
    writeFileSync(kept, serialize(results));
  }
  return results;
}

if (!isMainThread && workerData?.study)
  parentPort.postMessage(await seeded(studies[workerData.study]));
