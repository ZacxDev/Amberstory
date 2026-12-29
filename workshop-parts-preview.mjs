import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, preset, encodeRun, namedPrefix } from "./playtest.ts";

const browser=await chromium.launch({executablePath:chromePath(),args:["--enable-unsafe-swiftshader"]});
try{
 for(const mobile of [false,true]){
  const page=await browser.newPage({viewport:{width:mobile?390:1300,height:800},hasTouch:mobile,deviceScaleFactor:mobile?1:.7});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("response",r=>{if(r.status()>=400)errors.push(r.url())});
  const run=preset("smelting"),p=run.world.players[0];
  const b=p.buildings.find(b=>b.kind==="haft");
  Object.assign(p,{x:b.x,y:b.y+48,activeWorkshop:b.uid,plantCord:1});
  await page.addInitScript(([key,data,prefix])=>{
    localStorage[key]=data;
    localStorage["maple.world.7"]="campaign";
    localStorage[prefix+"test"]="checkpoint";
    const timer=window.setInterval;
    window.setInterval=(fn,ms,...args)=>{
      if(ms!==50)return timer(fn,ms,...args);
      window.step=fn;return 0;
    };
  },[activeKey,encodeRun(run),namedPrefix]);
  const advance=n=>page.evaluate(([n,key])=>{
    for(let i=0;i<n;i++)window.step();
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[key]).world.players[0];
  },[n,activeKey]);
  const click=async k=>{const op=page.locator('[data-op="'+k+'"]:visible').first();await (mobile?op.tap():op.click())};
  await page.goto("http://127.0.0.1:"+(process.env.PORT||5174)+"/?playtest");
  await page.locator("#playtest-bar").waitFor();
  await advance(1);
  await page.locator('footer [data-op="inventory"]').click();
  await click("bagView:industry");
  await page.locator('[data-recipe="stoneWeight"]').scrollIntoViewIfNeeded();
  await page.screenshot({path:"/tmp/haft-parts-"+mobile+".png"});
  await click("industryQueue:stoneWeight");
  await advance(65);
  const weight=page.locator('.station-output [data-item="stoneWeight"]');
  await weight.waitFor();
  const next=page.locator("[data-station-next]");
  assert.match(await next.innerText(),/Collect/i);
  if(mobile) await next.tap();
  else await page.keyboard.press("n");
  assert.equal((await advance(1)).stoneWeight,1);
  await click("industryQueue:stoneFlail");
  const after=await advance(110);
  const flail=after.buildings.find(s=>s.uid===b.uid).finished.find(s=>s?.id==="flail");
  assert.ok(flail?.gear?.uid);
  assert.equal(after.stoneWeight,0);
  assert.equal(after.plantCord,0);
  assert.deepEqual(await page.evaluate(prefix=>[localStorage["maple.world.7"],localStorage[prefix+"test"]],namedPrefix),["campaign","checkpoint"]);
  assert.deepEqual(errors,[]);
  console.log(mobile?"Phone":"Desktop","crafted weight, collected it and assembled a flail");
  await page.close();
 }
}finally{await browser.close()}
