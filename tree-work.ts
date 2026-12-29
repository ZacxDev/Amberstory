// All tree art shares a harvestable tree node. Species follow stable resource
// indices and regions, never the current foliage or season.
const common = { name: "Tree", extra: 0 };
const pine = { name: "Pine", extra: 2 };
const willow = { name: "Willow", extra: 1 };
export const maximumTreeWear = 6 + Math.max(common.extra, pine.extra, willow.extra);
export function treeProfile(index: number, zone: string) {
  if (index % 11 === 3) return pine;
  return zone === "Willowfen" ? willow : common;
}
type Axe = {
  gear?: { material?: string; level: number; upgrade: number };
  tool?: { reinforced: boolean };
};
// Additional effort is spread over the existing six hits. Mixed crews can
// finish the same tree even when their axe grades differ.
export function treeWork(index: number, zone: string, hit: number, axe?: Axe) {
  const { gear, tool } = axe ?? {};
  const upgraded =
    tool?.reinforced ||
    gear?.material === "copper" ||
    gear?.material === "bronze" ||
    (gear && (gear.level > 1 || gear.upgrade > 0));
  const extra = upgraded ? 0 : treeProfile(index, zone).extra;
  return {
    time: 1 + extra / 6,
    wear: 1 + Number(extra > 0 && hit % (6 / extra) === 0),
  };
}
