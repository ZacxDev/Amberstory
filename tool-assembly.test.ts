import test from "node:test";
import assert from "node:assert/strict";
import { toolSlots } from "./equipment.ts";
import { command, tick, type World } from "./world.ts";
import { encodeRun, decodeRun, preset } from "./playtest.ts";
import { wearTool, validCondition } from "./tools.ts";
import { toolHeads, fromFlake, assembleTool, cords } from "./axe-model.ts";

function advance(w: World, n: number) {
  while (n-- > 0) tick(w);
}
for (const tool of toolSlots) {
  const head = toolHeads[tool];
  test(
    tool +
      " requires a shaped head, a finished cord and wood, even for a spare",
    () => {
      const run = preset("fresh"),
        w = run.world,
        p = w.players[0];
      Object.assign(p, { wood: 2, stone: 4, fiber: 4, flintStone: 2, treeResin:2 });
      const start = () => command(w, p, { op: "craftTool", key: tool });
      const part = (key: string, n = 60) => {
        command(w, p, { op: "makeComponent", key });
        assert.equal(p.craft?.id, key);
        advance(w, n);
      };
      start();
      assert.equal(p.craft, null);
      if (fromFlake(tool)) part("flake", 40);
      part(head);
      start();
      assert.equal(p.craft, null);
      part("plantCord");
      p.wood = 0;
      start();
      assert.equal(p.craft, null);
      p.wood = 2;
      start();
      advance(w, 59);
      assert.equal(p[head], 1);
      const saved = decodeRun(encodeRun(run)).world,
        q = saved.players[0];
      advance(saved, 20);
      assert.equal(q.craft?.elapsed, 59);
      assert.equal(q[head], 1);
      command(saved, q, { op:"holdComponent", key:tool });
      tick(saved);
      const i = q.bag.findIndex((item) => item?.id === tool);
      assert.deepEqual(q.bag[i]?.tool, assembleTool(tool, "plantCord"));
      assert.deepEqual([q.wood, q[head], q.plantCord], [1, 0, 0]);
      command(saved, q, { op: "equip", key: tool, i });
      command(saved, q, { op: "craftTool", key: tool });
      assert.equal(q.craft, null);
      wearTool(saved, q, tool);
      q.sinewCord = 1;
      command(saved, q, { op: "serviceTool", key: tool + ":sinewCord" });
      advance(saved, 40);
      const worn = q.toolCondition[tool]!.parts!;
      assert.equal(worn.head.hp, worn.head.max - 1);
      assert.equal(worn.cord.id, "sinewCord");
      command(saved, q, { op: "serviceTool", key: tool + ":disassemble" });
      q.plantCord = 1;
      command(saved, q, { op: "assembleTool", key: tool + ":plantCord" });
      advance(saved, 60);
      const rebuilt = q.bag.find((item) => item?.id === tool)!.tool!;
      assert.deepEqual(rebuilt.parts!.head, worn.head);
      assert.deepEqual(rebuilt.parts!.handle, worn.handle);
      assert.ok(validCondition(tool, rebuilt));
    },
  );
  test(tool + " cannot use a head belonging to another template", () => {
    for (const cord of cords)
      for (const other of toolSlots)
        assert.equal(
          validCondition(tool, assembleTool(other, cord)),
          tool === other,
        );
  });
}
