// One simulation tick is 50 ms. Day boundaries occur at 06:00.
export const dayTicks=36000,hourTicks=1500,daylightTicks=24000,seasonDays=7,yearDays=4*seasonDays;
const seasons=["Spring","Summer","Autumn","Winter"] as const;
export const seasonAt=(t:number)=>seasons[Math.floor(t/(dayTicks*seasonDays))%4];
export function timeAt(t:number){
 const day=1+Math.floor(t/dayTicks),sinceDawn=t%dayTicks;
 const h=(sinceDawn/hourTicks+6)%24,hour=Math.floor(h),minute=Math.floor(sinceDawn*60/hourTicks)%60;
 const night=sinceDawn>=daylightTicks,deep=hour>=2&&hour<5;
 const phase=deep?"Deep night":hour<2?"Night":hour<6?"Predawn":hour<8?"Sunrise":hour<14?"Morning":hour<20?"Afternoon":hour<22?"Sunset":"Night";
 const darkness=h<5?1:h<6?1-.78*(h-5):h<8?.22*(8-h)/2:h<20?0:h<22?(h-20)*.4:.8+.1*(h-22);
 return {day,hour,minute,night,deep,phase,darkness,sinceDawn,season:seasonAt(t),year:1+Math.floor((day-1)/yearDays),date:1+(day-1)%seasonDays};
}

export function timeText(t:number){
 const {hour,minute}=timeAt(t);
 return String(hour).padStart(2,"0")+":"+String(minute).padStart(2,"0");
}
export function calendarDate(t:number){
 const c=timeAt(t);return c.season+" "+c.date+" · Year "+c.year;
}
export function fatigue(rest:number,refreshed=false){
 if(rest>=80&&refreshed)return {name:"Well rested",work:1.05,move:1,damage:1,recovery:1};
 if(rest>=50)return {name:"Rested",work:1,move:1,damage:1,recovery:1};
 if(rest>=30)return {name:"Tired",work:.9,move:.95,damage:1,recovery:1};
 if(rest>=15)return {name:"Fatigued",work:.75,move:.85,damage:.9,recovery:1};
 if(rest>0)return {name:"Exhausted",work:.6,move:.75,damage:.75,recovery:1};
 return {name:"Severely exhausted",work:.5,move:.7,damage:.75,recovery:1.4};
}
export const hungry = 25;
export const hungerRate = (n: number) => n > hungry ? 1 : n > 10 ? .85 : n > 0 ? .7 : .5;
export const injuryRate = (hp: number) => hp > 35 ? 1 : hp > 15 ? .9 : .8;
export type Vitals = {hp:number; hunger:number; rest:number; refreshed?:boolean};

// Apply each condition once. Injury never prevents a retreat.
export function rates(p: Vitals) {
  const energy = fatigue(p.rest, p.refreshed);
  const food = hungerRate(p.hunger);
  const strength = food * injuryRate(p.hp);
  return {
    name:energy.name, work:energy.work * strength, move:energy.move * food * (p.hunger>100?.8:1),
    damage:energy.damage * strength, recovery:energy.recovery,
  };
}
