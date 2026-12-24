import { founderId } from "../character-control.ts";
import { preset, encodeRun, decodeRun } from "../playtest.ts";
import { command, hurtPlayer, tick } from "../world.ts";
import type { CampaignCheck } from "./campaign.ts";

// Set up the setback in a disposable world. Transfers, aid and recovery
// must then use the ordinary game rules, including a real checkpoint.
export function controlStudy(): CampaignCheck[] {
  const run = preset("town"),
    w = run.world,
    p = w.players[0],
    fern = p.residents[0];
  fern.x = p.x;
  fern.y = p.y;
  fern.personal = [{ id: "food", amount: 2 }, null, null, null, null, null];
  p.gold = 31;
  hurtPlayer(p, 1000);
  tick(w);
  const checks: CampaignCheck[] = [];
  const record = (key: string, title: string, ok: boolean, detail: string) =>
    checks.push({
      id: "control-" + key,
      title,
      status: ok ? "pass" : "fail",
      detail,
    });
  record(
    "fall",
    "Nearest rescuer",
    p.controlledCharacterId === fern.id &&
      p.founder?.fallen === true &&
      p.founder.body?.gold === 15,
    "Town preset · Fern starts next to the founder. After the fall, control went to " +
      (p.residents.find((r) => r.id === p.controlledCharacterId)?.name ??
        "the founder") +
      ". Founder gold remaining from 31 · " +
      p.founder?.body?.gold +
      ".",
  );
  const loaded = decodeRun(encodeRun(run)).world,
    q = loaded.players[0];
  command(loaded, q, { op: "aidRevive", i: founderId });
  record(
    "aid",
    "Rescue after reloading",
    q.controlledCharacterId === fern.id && q.food === 1 && q.founder?.hp === 50,
    "After loading the checkpoint, Fern has " +
      q.food +
      " of two food remaining and the founder has " +
      q.founder?.hp +
      " HP. A successful rescue leaves control with Fern.",
  );
  const count = q.residents.length + 1;
  let falls = 0;
  for (; falls < count && !q.dead; falls++) {
    hurtPlayer(q, 1000);
    tick(loaded);
  }
  const wiped = q.dead;
  command(loaded, q, { op: "respawn" });
  record(
    "recovery",
    "Emergency recovery",
    wiped &&
      falls === count &&
      q.hp === 70 &&
      q.zone === q.name &&
      q.controlledCharacterId === undefined &&
      q.gold === 7 &&
      q.residents.every((r) => r.fallen),
    falls +
      " consecutive falls. Emergency recovery returned the founder with " +
      q.hp +
      " HP and " +
      q.gold +
      " gold. The second founder fall should halve 15 gold once, leaving seven.",
  );
  return checks;
}
