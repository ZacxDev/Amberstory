import test from "node:test";
import assert from "node:assert/strict";
import {dayTicks,daylightTicks,seasonDays,timeAt,timeText,hourTicks,rates} from "./clock.ts";
import {preset,encodeRun,decodeRun} from "./playtest.ts";
import {world,command,tick,restoreWorld,player,interactions,site} from "./world.ts";
import {advanceWorld,sleepReason,tickRest,bedRate} from "./sleep.ts";
import {shift} from "./residents.ts";
import {statusArt} from "./daylight-view.ts";

test("A day starts at six with twenty minutes of daylight and ten of darkness",()=>{
 assert.equal(dayTicks,36000);assert.equal(daylightTicks,24000);
 for(const [t,time,phase] of [[0,"06:00","Sunrise"],[3000,"08:00","Morning"],[12000,"14:00","Afternoon"],[21000,"20:00","Sunset"],[24000,"22:00","Night"],[27000,"00:00","Night"],[30000,"02:00","Deep night"],[34500,"05:00","Predawn"],[36000,"06:00","Sunrise"]] as const){
 assert.equal(timeText(t),time);assert.equal(timeAt(t).phase,phase)
 }
 assert.equal(timeAt(seasonDays*dayTicks).season,"Summer");
 assert.equal(timeAt(28*dayTicks).year,2);assert.equal(timeAt(28*dayTicks).date,1);
 assert.equal(shift(9000,true),"Lunch");assert.equal(shift(21000,true),"Rest");
});
test("Bed interactions open a choice and advance sleep without free instant healing",()=>{
 const run=preset("sleeping"),w=run.world,p=w.players[0];
 const bed=interactions(w,p).find(a=>a.label==="Bedroll")!;
 command(w,p,{op:"go",x:bed.x,y:bed.y,key:bed.key});
 for(let i=0;i<10;i++)tick(w);
 assert.equal(p.interaction,"sleep");assert.equal(p.hp,65);
 assert.equal(bedRate(w,p),10);
 command(w,p,{op:"sleep",key:"dawn"});
 advanceWorld(w);
 assert.equal(p.sleepUntil,dayTicks);
 const copy=decodeRun(encodeRun(run)).world,q=copy.players[0];
 while(q.sleepUntil)advanceWorld(copy);
 assert.equal(copy.t,dayTicks);assert.equal(q.rest,100);assert.equal(q.hp,100);assert.ok(q.hunger<100);
 assert.equal(q.refreshed,true);assert.equal(rates(q).work,1.05);
 assert.equal(q.lighting.fixtures[0].fuel,12000);
});
test("Rest never forces collapse and recovery needs a bed, agreement and a safe period",()=>{
 const run=preset("sleeping"),w=run.world,p=w.players[0];
 w.t=3000;p.rest=100;
 for(w.t=1;w.t<=dayTicks;w.t++)tickRest(w,p);
 assert.equal(rates(p).name,"Tired");
 for(;w.t<=dayTicks*2;w.t++)tickRest(w,p);
 assert.equal(p.rest,0);assert.equal(p.dead,false);assert.equal(rates(p).work,.5);
 w.t=3000;
 const q=player(2,false,123,true);
 w.players.push(q);q.customized=true;q.buildings.push({...site("house",0,0),uid:12,placed:[{x:0,y:0,index:0,flip:false},{x:121,y:0,index:1,flip:false}]});
 q.zone=q.name+"/house";q.roomId=12;q.x=q.y=0;q.rest=40;
 assert.equal(bedRate(w,q),16);
 const online=new Set([0,2]);
 command(w,p,{op:"sleep",key:"nap"});advanceWorld(w,online);
 assert.equal(w.t,3001);assert.equal(p.sleepUntil,0);
 command(w,q,{op:"sleep",key:"nap"});advanceWorld(w,online);
 assert.ok(q.sleepUntil>0);assert.equal(q.sleepUntil,p.sleepUntil);
 command(w,q,{op:"wake"});advanceWorld(w,online);
 assert.equal(p.sleepUntil,0);assert.equal(q.sleepUntil,0);
 assert.match(sleepReason(w,p,"nap"),/Already/);
 w.t+=dayTicks;p.raidAt=w.t+300;
 command(w,p,{op:"sleep",key:"nap"});assert.equal(p.sleepVote,"");
 p.raidAt=0;p.zone=p.name;command(w,p,{op:"sleep",key:"nap"});assert.equal(p.sleepVote,"");
});
test("A daytime nap lasts two hours and a raid interrupts the next one",()=>{
 const w=preset("sleeping").world,p=w.players[0];w.t=4000;
 command(w,p,{op:"sleep",key:"nap"});do{advanceWorld(w)}while(p.sleepUntil);
 assert.equal(w.t,4000+2*hourTicks);assert.ok(Math.abs(p.rest-45)<.001);
 w.t+=dayTicks;command(w,p,{op:"sleep",key:"nap"});tick(w);
 p.wall=1;p.wallHP=90;p.raidAt=w.t+400;tick(w);assert.equal(p.sleepUntil,0)
});
test("Legacy saves acquire rest and lighting once and keep calendar deadlines",()=>{
 const run=preset("weaving"),old=JSON.parse(encodeRun(run));
 old.world.nodes[1].ready=old.world.t+100;
 for(const a of old.world.players){
 for(const k of ["rest","refreshed","napDay","sleepVote","sleepUntil","sleepStarted","lighting"])delete a[k];
 a.hungerTicks=46;
 }
 for(const w of [restoreWorld(structuredClone(old.world)),decodeRun(JSON.stringify(old)).world]){
 assert.equal(w.players[0].rest,100);
 assert.equal(w.players[0].hungerTicks,276);
 assert.equal(w.nodes[1].ready,old.world.t+100);
 assert.deepEqual(w.players[0].lighting.fixtures,[]);
 assert.equal(restoreWorld(w).players[0].hungerTicks,276);
 }
});
test("Icon-only activities distinguish resting, working and blocked deliveries",()=>{
 assert.match(statusArt("Building","build"),/status-build/);
 const sleeping=statusArt("Resting · Needs storage space","food");
 assert.match(sleeping,/status-sleep/);assert.match(sleeping,/storage-warning/);
 assert.doesNotMatch(sleeping,/>Resting/);
 assert.match(statusArt("Needs hammer","build"),/avatar-hammer/);
});
