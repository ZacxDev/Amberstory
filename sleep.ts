import {dayTicks,hourTicks,timeAt,daylightTicks} from "./clock.ts";
import {dist,interactions,interactionReach,note,tick,type Player,type World} from "./world.ts";
import {nightThreat} from "./night.ts";
import {roomSite} from "./construction.ts";
import {drain} from "./feedback.ts";
import { effortRates,playerActivity,restCost } from "./activity.ts";
export type SleepMode="nap"|"dawn";
export function restState(){
 return {rest:100,exertion:0,meleeUntil:0,refreshed:false,napDay:0,sleepVote:"" as SleepMode|"",sleepUntil:0,sleepStarted:0};
}
export function restoreRest(p:Player,t:number){
 p.exertion ??= 0; p.meleeUntil ??= 0;
 if(p.rest===undefined){
 Object.assign(p,restState());
 // Keep the fraction of a hunger interval earned before calendar time.
 for(const person of [p,...(p.residents??[])])if(person.hungerTicks&&person.hungerTicks<80&&person.hunger>0)person.hungerTicks*=6;
 if(p.foodLog)p.foodLog.ticks*=6;
 if(p.nextMeal>t)p.nextMeal=t+Math.min(dayTicks,(p.nextMeal-t)*6);
 }
}
export function validRest(p:Player,t:number){
 const validLoad=(a:{exertion?:number})=>a.exertion===undefined||(Number.isFinite(a.exertion)&&a.exertion>=0&&a.exertion<=4);
 return validLoad(p)&&p.residents.every(r=>validLoad(r)&&(r.rest===undefined||(Number.isFinite(r.rest)&&r.rest>=0&&r.rest<=100)))&&
 (p.meleeUntil===undefined || Number.isSafeInteger(p.meleeUntil))&&Number.isFinite(p.rest)&&p.rest>=0&&p.rest<=100&&typeof p.refreshed==="boolean"&&
 [p.napDay,p.sleepUntil,p.sleepStarted].every(n=>Number.isSafeInteger(n)&&n>=0)&&p.sleepStarted<=t&&p.sleepUntil<=t+dayTicks&&
 ["","nap","dawn"].includes(p.sleepVote)&&(!p.sleepUntil||(!!p.sleepVote&&p.sleepUntil>t));
}
export function bedRate(w:World,p:Player){
 if(p.zone===p.name+"/tent")return 10;
 const b=roomSite(w,p);
 return b?.placed?.some(f=>f.index===1)||b&&!b.placed?16:14;
}
export function nearBed(w:World,p:Player){
 return [p.name+"/tent",p.name+"/house"].includes(p.zone)&&!!roomSite(w,p)&&
 interactions(w,p).some(a=>(a.label==="Bed"||a.label==="Bedroll")&&dist(p,a)<interactionReach)
}
export function sleepDuration(w:World,mode:SleepMode){
 return mode==="dawn"?dayTicks-w.t%dayTicks:2*hourTicks;
}
export function sleepReason(w:World,p:Player,mode:SleepMode){
 if(p.dead||!nearBed(w,p))return "Stand beside a bed in your own home";
 if(p.craft||p.target||p.harvest>=0)return "Finish your task first";
 if(p.raidAt||p.underAttack)return "Defend your settlement first";
 if(p.rescue.phase==="fighting"||p.cool>w.t)return "Wait until you are safe";
 const c=timeAt(w.t);
 if(mode==="nap"){
 if(c.night||c.sinceDawn>daylightTicks-2*hourTicks)return "Nap before 20:00";
 if(p.napDay===c.day)return "Already napped today";
 }else if(!c.night)return "Sleep after 22:00";
 return nightThreat(w,p);
}
export function wake(p:Player){p.sleepUntil=0;p.sleepStarted=0;p.sleepVote=""}
export function sleepCommand(w:World,p:Player,op:string,key:string){
 if(op==="wake"){wake(p);return true}
 if(op==="sleep"&&(key==="dawn"||key==="nap")){
 const why=sleepReason(w,p,key);
 if(why)note(w,p,why);else p.sleepVote=key;
 return true
 }
 return !!(p.sleepUntil||p.sleepVote)
}
function party(w:World,online?:Set<number>){
 return w.players.filter(a=>!a.bot&&!a.offline&&(!online||online.has(a.id)))
}
export function beforeSleepTick(w:World,online?:Set<number>){
 if(!w.players.some(a=>!a.bot&&a.sleepVote))return;
 const group=party(w,online),first=group[0]?.sleepVote;
 const sleeping=group.some(p=>p.sleepUntil);
 if(!sleeping){
 for(const p of group)if(p.sleepVote){
 const why=sleepReason(w,p,p.sleepVote);
 if(why){wake(p);note(w,p,why)}
 }
 if(!first||!group.every(p=>p.sleepVote===first))return;
 for(const p of group){
 p.sleepStarted=w.t;p.sleepUntil=w.t+sleepDuration(w,first);
 if(first==="nap")p.napDay=timeAt(w.t).day;
 }
 }else if(!first||!group.every(p=>p.sleepVote===first&&!!p.sleepUntil)){
 for(const p of group){wake(p);note(w,p,"Rest interrupted · party changed")}
 }
}
export function tickRest(w:World,p:Player){
 if(p.dead){wake(p);return}
 if(p.sleepUntil){
 const rate=bedRate(w,p);
 p.rest=Math.min(100,p.rest+rate/hourTicks);
 if(p.hunger>25&&(w.t-p.sleepStarted)%300===0)p.hp=Math.min(100,p.hp+1);
 if(p.rest>=80)p.refreshed=true;
 return
 }
 const loss=restCost(w.t)*effortRates(p,playerActivity(p,w.t)).rest;
 const old=p.rest;p.rest=Math.max(0,p.rest-loss);
 if(p.rest<80)p.refreshed=false;
 for(const n of [50,30,15])if(old>=n&&p.rest<n)note(w,p,"Rest below "+n+"% · Find your bed");
}
export function afterSleepTick(w:World,online?:Set<number>){
 // Rivals sleep in real world time. Their own bed and danger determine wakeup,
 // independently of the multiplayer vote and human fast-forward.
 for(const p of w.players)if(p.bot&&p.sleepUntil&&(p.sleepUntil<=w.t||p.raidAt||p.underAttack||!nearBed(w,p)||nightThreat(w,p)))wake(p);
 if(!w.players.some(p=>!p.bot&&p.sleepUntil))return;
 const group=party(w,online);
 const why=group.map(p=>p.raidAt||p.underAttack?"Raid warning":p.dead||!nearBed(w,p)?"Shelter lost":nightThreat(w,p)).find(Boolean);
 if(why||group.some(p=>p.sleepUntil<=w.t))for(const p of group){
 wake(p);note(w,p,why?"Awakened · "+why:"Awake · "+Math.round(p.rest)+"% rested")
 }
}
// Keep every economy and combat tick. Yield frequently to the browser/network.
export function advanceWorld(w:World,online?:Set<number>){
 const deadline=performance.now()+22;
 for(let i=0;i<240;i++){
 tick(w,online);
 if(!w.players.some(a=>!a.bot&&!a.offline&&a.sleepUntil))break;
 drain(w);
 if(performance.now()>=deadline)break
 }
}
