// The long simulations behind a report. Each starts its own world from a fixed
// seed and returns plain data, so they can run side by side in any order.
// ATLAS_JOBS is how many to run at once. The default of one keeps a build in
// the background from slowing the game or anything else on the computer.
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { campaign } from "./campaign.ts";
import { playstyles, profiles } from "./playstyles.ts";
import { townStudy } from "./town-study.ts";

const studies = { campaign, town: townStudy };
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

// Longest first, so none of them is left to run alone at the end.
export async function runStudies(jobs = Number(process.env.ATLAS_JOBS ?? 1)) {
  if (!Number.isInteger(jobs) || jobs < 1) throw Error("ATLAS_JOBS must be a whole number from 1");
  const names = Object.keys(studies),
    results = {};
  const next = async () => {
    for (let name = names.shift(); name; name = names.shift())
      results[name] = jobs > 1 ? await inWorker(name) : await seeded(studies[name]);
  };
  await Promise.all(Array.from({ length: jobs }, next));
  return results;
}

if (!isMainThread && workerData?.study)
  parentPort.postMessage(await seeded(studies[workerData.study]));
