import {chromePath} from "./scripts/browser.mjs";
import {chromium} from "playwright";
import assert from "node:assert/strict";
import {activeKey,namedPrefix} from "./playtest.ts";
const browser=await chromium.launch({executablePath:chromePath(),args:["--enable-unsafe-swiftshader"]});
const page=await browser.newPage({viewport:{width:1360,height:840}});
const errors=[];
page.on("response",r=>{if(r.status()>=400)errors.push(r.url())});
page.on("pageerror",e=>{console.log(e.message);errors.push(e.message)});
page.setDefaultTimeout(19000);
const shot=async key=>{await page.waitForTimeout(400);await page.screenshot({path:"/tmp/day-"+key+".png"})};
const button=k=>page.locator('[data-op="'+k+'"]:visible').first();
const start=async key=>{await page.goto("http://127.0.0.1:"+(process.env.PORT||5174)+"/?playtest="+key);await button("calendar").waitFor();await page.locator(".rest-meter").waitFor();await shot(key)};
const state=()=>page.evaluate(key=>{window.dispatchEvent(new Event("pagehide"));return JSON.parse(localStorage[key]).world},activeKey);
try{
 await page.addInitScript(key=>{localStorage["maple.world.7"]??="preserve";localStorage[key]??="preserve"},namedPrefix+"old");
 for(const key of ["sunrise","sunset","midnight","night-hunt","exhaustion","regrowth","town"]){
 await start(key);
 if(key==="town"){
 const b=page.locator('#places .duty-icon:visible').first();await b.waitFor();
 assert.equal(await b.innerText(),"");
 await b.focus();await shot("focus");
 await b.click({force:true});await page.locator(".person-sheet").waitFor();await button("close").click();
 }
 }
 await start("sleeping");await button("calendar").click();await shot("sleep-dialog");
 await button("sleep:dawn").click();await page.locator("#night-veil:visible").waitFor();await shot("dream");
 await page.locator("#night-veil").waitFor({state:"hidden",timeout:60000});
 const w=await state();assert.ok(w.t>=36000&&w.players[0].rest>=99);assert.equal(w.players[0].hp,100);await shot("awake");
 await page.setViewportSize({width:390,height:760});await start("sunset");
 await button("calendar").click();await shot("phone");assert.ok(await page.locator("dialog[open]").evaluate(d=>d.scrollWidth<=d.clientWidth+1));
 assert.deepEqual(await page.evaluate(k=>[localStorage["maple.world.7"],localStorage[k]],namedPrefix+"old"),["preserve","preserve"]);
 assert.deepEqual(errors,[]);console.log("Calendar, icons, lighting, growth, exhaustion, dawn sleep and phone checks passed.");
}catch(e){await shot("error");console.error(errors);throw e}finally{await browser.close()}
