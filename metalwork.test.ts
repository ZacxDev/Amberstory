import { travel as moveFixture } from "./world.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { collect } from "./exchange-fixture.ts";
import { gate } from "./recruitment.ts";
import { tick, command, type Kind } from "./world.ts";
import { projectAction, duration, needed, unlock } from "./construction.ts";
import { industryRecipes, tickIndustry } from "./industry.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { objective, metalGoal } from "./journal.ts";
import { stackKey } from "./exchanges.ts";

for (const start of ["haft", "leatherworks", "fresh"] as const) {
  const kind = start === "fresh" ? "haft" : start;
  test(
    "Manual " +
      start +
      " route builds, refines, upgrades and equips through bronze without Flint",
    () => {
      const run = preset(start === "fresh" ? "fresh" : "artisans"),
        w = run.world,
        p = w.players[0];
      const tool = kind === "haft";
      const goal = () => objective(p, w.t);

      assert.ok(unlock(p, "furnace"));
      const visit = (site: { x: number; y: number }) =>
        Object.assign(p, { x: site.x, y: site.y + 43 });
      function build(k: Kind, x: number, y: number) {
        command(w, p, { op: "build", key: k, x, y });
        assert.equal(p.projects[0]?.kind, k);
        finish();
        return p.buildings.find((b) => b.kind === k)!;
      }
      function finish() {
        const j = p.projects[0];
        visit(j);
        projectAction(w, p, j.uid);
        for (let strike = 0; strike < 160 && p.projects.includes(j); strike++) {
          w.t += 10;
          if (!p.toolCondition.hammer!.hp) {
            const parts=p.toolCondition.hammer!.parts;
            if(!parts) command(w,p,{op:"repairTool",key:"hammer"});
            else for(const piece of Object.values(parts)) if(!piece.hp) {
              if(piece.id!=="wood"){
                command(w,p,{op:"makeComponent",key:piece.id});
                for(let t=0;t<85 && p.craft;t++)tick(w);
              }
              command(w,p,{op:"serviceTool",key:"hammer:"+piece.id});
              for (let n = 0; n < 40; n++) tick(w);
              assert.ok(piece.id==="wood" ? p.toolCondition.hammer!.parts!.handle.hp : p.toolCondition.hammer!.parts![piece.id==="hammerHead"?"head":"cord"].hp,p.notice);
            }
          }
          projectAction(w, p, j.uid, true);
        }
        assert.equal(p.projects.length, 0, p.notice);
      }
      function produce(k: Kind, key: string, count = 1) {
        const b = p.buildings.find((a) => a.kind === k)!;
        visit(b);
        const y = b.uid!;
        const recipe = industryRecipes[key];
        if (recipe.heat)
          command(w, p, { op: "industryAuto", key: "charcoal", x: 1, y });
        command(w, p, { op: "industryQueue", key, i: count, y });
        command(w, p, { op: "craftHeld", i: 1 });
        assert.equal(b.industry?.queue[0]?.key, key, p.notice);
        for (let j = 0; j < recipe.ticks * count + 25; j++) {
          w.t++;
          tickIndustry(w, p);
        }
        assert.equal(b.industry?.queue.length, 0, key);
        for (const [i, s] of b.finished!.entries())
          if (s)
            command(w, p, {
              op: "collectCraft",
              key: stackKey(s),
              i,
              x: -1,
              y,
            });
        assert.ok(!b.finished!.some(Boolean));
      }
      function upgrade(k: Kind) {
        const i = p.buildings.findIndex((s) => s.kind === k),
          b = p.buildings[i];
        const level = b.level;
        command(w, p, { op: "upgrade", i });
        const j = p.projects[0];
        assert.ok(j);
        assert.equal(
          needed(j, level === 2 ? "bronze" : "copper"),
          level === 2 ? 3 : k === "furnace" ? 2 : 1,
        );
        assert.ok(duration(j) > duration({ ...j, fromLevel: undefined }));
        assert.equal(
          decodeRun(encodeRun(run)).world.players[0].projects[0].fromLevel,
          level,
        );
        finish();
        assert.equal(b.level, level + 1);
      }
      if (start === "fresh") {
        // Accelerate travel and supply gathering only. Earn the prerequisites
        // in the same campaign without seeding a quest, station or tool.
        const wait = (n: number) => {
          while (n-- > 0) tick(w);
        };
        p.customized = true;
        w.nodes = w.nodes.filter(
          (n) => n.zone !== p.name || !["tree", "rock", "ore"].includes(n.kind),
        );
        Object.assign(p, {
          wood: 55,
          stone: 30,
          fiber: 28,
          flintStone: 2,
          treeResin:1,
          hide: 4,
          food: 15,
          gold: 15,
        });
        for (const key of ["flake", "axeHead", "plantCord"] as const) {
          command(w, p, { op: "makeComponent", key });
          wait(60);
          assert.equal(p[key], 1, p.notice);
        }
        for (const key of ["axe", "hammer", "pickaxe", "spear"] as const) {
          if(key!=="axe"){
            if(key==="spear"){command(w,p,{op:"makeComponent",key:"flake"});wait(40)}
            command(w,p,{op:"makeComponent",key:key==="spear"?"spearPoint":key==="hammer"?"hammerHead":"pickHead"});wait(60);
            command(w,p,{op:"makeComponent",key:"plantCord"});wait(60);
          }
          command(w, p, { op: "craftTool", key });
          command(w, p, { op: "craftHeld", i: 1 });
          wait(85);
          command(w, p, {
            op: "equip",
            key,
            i: p.bag.findIndex((s) => s?.id === key),
          });
          assert.equal(p.equipped[key], key, p.notice);
        }
        const rack = build("rack", -150, -55);
        visit(rack);
        command(w, p, { op: "go", key: "rack", x: rack.x, y: rack.y });
        wait(15);
        for (let n = 0; n < 4; n++) {
          command(w, p, {
            op: "tan",
            key: "load",
            i: p.activeRack,
            x: p.bag.findIndex((s) => s?.id === "hide"),
          });
          wait(301);
          command(w, p, { op: "tan", key: "collect", i: p.activeRack });
        }
        assert.equal(p.leather, 4, p.notice);
        const tent = build("tent", 115, 120);
        Object.assign(p, {
          zone: p.name + "/tent",
          roomId: tent.uid,
          x: 0,
          y: 110,
        });
        command(w, p, { op: "furnish", key: "0-0", x: 0, y: 96 });
        Object.assign(p, gate, { zone: p.name, roomId: 0 });
        wait(130);
        command(w, p, { op: "welcome" });
        assert.equal(p.workers, 1, p.notice);
        command(w, p, { op: "job", key: "food" });
        const loom = build("weaver", -160, 100);
        visit(loom);
        Object.assign(p, { reed: 3, fern: 2 });
        command(w, p, { op: "craftBasket" });
        command(w, p, { op: "craftHeld", i: 1 });
        wait(90);
        collect(w, "basket");
        const fern = p.residents[0];
        Object.assign(p, { x: fern.x, y: fern.y });
        command(w, p, {
          op: "givePersonal",
          key: "basket",
          i: p.bag.findIndex((s) => s?.id === "basket"),
          x: -1,
          y: fern.id,
        });
        wait(900);
        assert.ok(
          "forage" in p.questHistory && "basketGift" in p.questHistory,
          p.notice,
        );
        build("tent", 260, 120);
        Object.assign(p, { zone: "Outskirts", x: -170, y: -80 });
        command(w, p, { op: "go", key: "meetreed", x: -170, y: -80 });
        command(w, p, { op: "recruit", key: "reed" });
        assert.ok(p.residents[1], p.notice);
        moveFixture(p, p.name);
        command(w, p, { op: "job", key: "guard", i: p.residents[1].id });
        wait(600);
        assert.ok("patrol" in p.questHistory, p.notice);
        p.wood += 30;
        const bench = build("bench", 120, -90);
        visit(bench);
        command(w, p, { op: "saw" });
        command(w, p, { op: "craftHeld", i: 1 });
        wait(90);
        collect(w, "plank");
        assert.equal(p.plank, 2);
        for (let i = 0; i < 3; i++) {
          command(w, p, { op: "craftPart", key: "binding" });
          command(w, p, { op: "craftHeld", i: 1 });
          wait(90);
          collect(w, "binding");
        }
      }
      assert.equal(goal().reward, "firstShop");
      build(kind, 270, -100);
      assert.equal(goal().reward, "firstGear");
      if(tool)produce(kind,"stoneEdge");
      produce(kind, tool ? "stoneAxe" : "wildwoodGloves");
      assert.equal(goal().hint, "Willowfen");
      assert.equal(unlock(p, "furnace"), "");
      Object.assign(p, { copperOre: 28, tinOre: 2, wood: 70, stone: 40 });
      build("kiln", -230, -200);
      produce("kiln", "charcoal", 5);
      build("furnace", -30, -110);
      assert.equal(goal().reward, "firstCopper");
      produce("furnace", "copper", 5);
      upgrade(kind);
      if(tool)produce(kind,"copperAxeHead");
      produce(kind, tool ? "copperAxe" : "copperGloves");
      assert.equal(goal().reward, "firstTin");
      upgrade("furnace");
      produce("furnace", "copper", 9);
      produce("furnace", "tin", 1);
      produce("furnace", "bronze", 1);
      assert.equal(p.bronze, 10);
      assert.equal(goal().reward, "bronzeGear");
      upgrade(kind);
      if(tool)produce(kind,"bronzeAxeHead");
      produce(kind, tool ? "bronzeAxe" : "bronzeGloves");
      // What is left of the first pour raises the Bloomery.
      upgrade("furnace");
      Object.assign(p, { ore: 2, charcoal: 3 });
      produce("furnace", "ironBloom", 1);
      assert.deepEqual([p.ironBloom, p.ore], [1, 0]);
      assert.equal(metalGoal(p), undefined);
      assert.equal(goal().reward, "rescue");
      const i = p.bag.findIndex((s) => s?.gear?.material === "bronze");
      assert.ok(i >= 0);
      p.xp = 500;
      command(w, p, { op: "equip", i, key: p.bag[i]!.id });
      assert.equal(p.wornGear[tool ? "axe" : "gloves"]?.material, "bronze");
      assert.ok(!p.specialists.includes("flint"));
    },
  );
}
