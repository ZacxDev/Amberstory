import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const mobile of [true,false]) {
    const page = await browser.newPage({
      viewport: mobile ? { width:390, height:780 } : { width:1280, height:800 },
      deviceScaleFactor: mobile ? 1 : 0.7,
      hasTouch:mobile,
    });
    const errors = [];
    page.on("pageerror",e=>errors.push(e.message));
    await page.addInitScript(prefix=>{
      localStorage["maple.world.7"]="keep";
      localStorage[prefix+"flint"]="prior";
      const timer=window.setInterval;
      window.setInterval=(fn,ms,...args)=>{
        if(ms===50){window.advance=fn;return 0}
        return timer(fn,ms,...args);
      };
    },namedPrefix);
    const step=n=>page.evaluate(([ticks,key])=>{
      for(let i=0;i<ticks;i++)window.advance();
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage[key]).world.players[0];
    },[n,activeKey]);
    const op=id=>page.locator(`[data-op="${id}"]:visible`).first();
    const press=loc=>mobile?loc.tap():loc.click();
    const click=id=>press(op(id));
    const shot=name=>page.screenshot({path:`/tmp/flint-${mobile?"phone":"desktop"}-${name}.png`});
    await page.goto("http://127.0.0.1:"+(process.env.PORT||5174)+"/?playtest=flint-axe");
    await page.locator("#playtest-bar").waitFor();
    await step(1);
    await click("inventory");
    await op("openAxe").waitFor();
    await shot("catalog");
    await click("openAxe");
    await op("makeComponent:flake:1").waitFor();
    if(mobile) {
      assert.equal(await page.locator(".pack-scroll").isVisible(),false);
      await click("toggleCraftPack");
      await page.locator(".pack-pane .part-match[data-item=flintStone]").waitFor();
      await click("toggleCraftPack");
    }
    await click("axeBack");
    await click("openAxe");
    await shot("recipe");
    for(const [key,ticks] of [["flake",40],["axeHead",60],["sinewCord",60]]){
      if (key === "sinewCord") {
        await click("axeSlot:cord");
        await click("axeCord:sinewCord");
      }
      await click("makeComponent:"+key+":1");
      const player=await step(ticks);
      assert.equal(player[key],1,key);
    }
    const img=()=>page.locator(".axe-plan .assembled-axe").getAttribute("src");
    await click("axeCord:plantCord");
    const plant=await img();
    await click("axeCord:sinewCord");
    const sinew=await img();
    assert.notEqual(plant,sinew);
    await page.locator(".axe-plan .tool-action").getByText(/130 uses/).waitFor();
    await shot("assembly");
    await click("craftTool:axe");
    const p=await step(60);
    assert.equal(p.bag.find(s=>s?.id==="axe").tool.parts.cord.id,"sinewCord");
    if(!await op("bags").count())await click("inventory");
    await click("bags");
    const axe=page.locator('.cell[data-item="axe"]').first();
    assert.equal(await axe.locator("img").getAttribute("src"),sinew);
    await press(axe);
    await op("axeService:binding").waitFor();
    await shot("inspect");
    await click("axeService:binding");
    const upgraded=await step(1);
    assert.equal(upgraded.bag.find(s=>s?.id==="axe").tool.hp,140);
    await click("askParts");
    await click("keepParts");
    await click("askParts");
    await click("axeService:disassemble");
    const disassembled=await step(1);
    assert.equal(disassembled.axeHead,1);
    assert.equal(disassembled.wood,4);
    assert.equal(disassembled.binding,0);
    assert.ok(!disassembled.bag.some(s=>s?.id==="axe"));
    assert.deepEqual(await page.evaluate(prefix=>[localStorage["maple.world.7"],localStorage[prefix+"flint"]],namedPrefix),["keep","prior"]);
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(mobile?"Phone":"Desktop","component crafts, previews, assembly, rebinding and disassembly passed");
  }
} finally {
  await browser.close();
}
