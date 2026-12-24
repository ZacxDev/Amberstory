import {Sprite,Texture,type Application,type Container} from "pixi.js";
import {timeAt} from "./clock";
import {lightSources} from "./lighting";
import type {Player,World} from "./world";
import {art,icon,residentStatus} from "./icons";
import {TriangleAlert} from "lucide";

const symbols:Record<string,string>={
 Following:"walk",Regrouping:"walk","Standing by":"wait","Holding position":"guard",Collecting:"haul",
 Idle:"idle",Assigned:"walk","Waiting for work":"wait","Seeking safe ground":"alarm",
 "Finding food":"forage",Foraging:"forage",Hauling:"haul",Delivered:"delivered",
 "Finding timber":"wood",Chopping:"wood","Finding stone":"stone",Mining:"stone",
 "Finding grass":"grass","Cutting fiber":"grass","Going home":"home",Resting:"sleep",
 "To farm":"farm",Farming:"farm",Trading:"trade",Smithing:"smith",Crafting:"build",Metalworking:"smith",Building:"build",Repairing:"build",
 Splitting:"wood",Sawing:"saw",Tanning:"tan","To workbench":"fletch",Fletching:"fletch","Arrows stocked":"delivered",
 Rallying:"alarm",Patrolling:"guard","On watch":"guard",Recovering:"heal",Wounded:"heal",
 Sheltering:"shelter","Backup spear":"combat","Taking position":"aim",Intercepting:"intercept",Shooting:"bow",Defending:"combat",
 "Walking home":"home","Needs revival":"heal",Eating:"eat","To lantern":"lamp","Tending lights":"lamp","Lighting ready":"lamp","Needs light fuel":"lamp"
};
export function statusArt(status:string,job:string){
 const [activity]=status.split(" · ");
 const rendered=residentStatus(status);
 const warning=rendered.includes("storage-warning")?rendered.slice(rendered.indexOf('<i class="storage-warning"')):"";
 const sprite=symbols[activity]??(activity==="To work"?({build:"build",plank:"wood",leather:"tan"} as Record<string,string>)[job]:undefined)??(activity.startsWith("To ")?"walk":"wait");
 if(warning&&!symbols[activity]&&!activity.startsWith("To "))return warning;
 return art("status-"+sprite)+(warning?'<span class="duty-badge">'+warning+'</span>':activity==="Wounded"||activity==="Needs revival"?icon(TriangleAlert):"");
}
export function daylightView(app:Application,root:Container){
 const canvas=document.createElement("canvas"),c=canvas.getContext("2d")!;
 canvas.width=768;canvas.height=512;
 const layer=new Sprite(Texture.from(canvas));layer.eventMode="none";layer.blendMode="multiply";
 const shine=document.createElement("canvas");shine.width=canvas.width;shine.height=canvas.height;
 const lights=shine.getContext("2d")!;
 const glints=new Sprite(Texture.from(shine));glints.eventMode="none";glints.blendMode="screen";
 app.stage.addChild(layer,glints);
 let last="";
 return (w:World,p:Player,indoor:boolean,reduce:boolean,preview:boolean)=>{
 const {hour,day,darkness,night}=timeAt(w.t);
 glints.visible=layer.visible=!indoor&&!preview&&darkness>0;
 if(!layer.visible){last="";return}
 const signature=[p.zone,Math.floor(w.t/(reduce?12:3)),Math.round(root.x),Math.round(root.y),root.scale.x,innerWidth,innerHeight].join("/");
 if(last===signature)return;
 last=signature;
 glints.width=layer.width=innerWidth;glints.height=layer.height=innerHeight;
 const W=canvas.width,H=canvas.height;
 for(const ctx of [c,lights]){ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);ctx.globalAlpha=1}
 const dusk=hour>=19||hour<8,twilight=dusk?Math.sin(darkness*Math.PI):0;
 const tint=c.createLinearGradient(0,0,W,H);
 const forest=p.zone==="Deepwood",marsh=p.zone==="Willowfen";
 tint.addColorStop(0,forest?"#364992":marsh?"#2462a4":"#4155ae");
 tint.addColorStop(1,marsh?"#106e88":p.zone==="Ridge"?"#6276bc":"#453689");
 c.globalAlpha=darkness*(forest?.96:.9);c.fillStyle=tint;c.fillRect(0,0,W,H);
 c.globalAlpha=twilight*.48;c.fillStyle=hour>=19?"#ff8734":"#ffcb80";c.fillRect(0,0,W,H);
 c.globalAlpha=1;
 c.scale(W/innerWidth,H/innerHeight);
 c.translate(root.x,root.y);c.scale(root.scale.x,root.scale.y);
 lights.setTransform(c.getTransform());
 const flicker=reduce?0:Math.sin(w.t*.26)*.025;
 function pool(x:number,y:number,r:number,alpha:number,cool=false){
 c.save();c.translate(x,y);c.scale(1,1/1.45);
 const grad=c.createRadialGradient(0,0,0,0,0,r);
 grad.addColorStop(0,"rgba(0,0,0,1)");grad.addColorStop(.58,"rgba(0,0,0,.7)");grad.addColorStop(1,"rgba(0,0,0,0)");
 c.globalCompositeOperation="destination-out";c.globalAlpha=alpha;c.fillStyle=grad;c.fillRect(-r,-r,2*r,2*r);
 c.globalCompositeOperation="source-over";c.globalAlpha=alpha*.32;
 const glow=c.createRadialGradient(0,0,0,0,0,r);
 glow.addColorStop(0,cool?"#85f7ff":"#fff4ac");glow.addColorStop(.56,cool?"#46dbfc55":"#ffb34383");glow.addColorStop(1,"#ffaf3b00");
 c.fillStyle=glow;c.fillRect(-r,-r,2*r,2*r);c.restore();
 }
 if(darkness){
  // Moonlight keeps the hero legible. Only actual light sources confer protection.
  pool(p.x,p.y-28,120,.38*darkness,true);
  for(const l of lightSources(w,p.zone)){
   const offset=l.kind==="beacon"?150:l.kind==="wall-torch"?62:l.kind==="lamppost"?78:l.kind==="campfire"?18:40;
   pool(l.x,l.y-12,l.radius*1.25,.92+flicker,["moonlamp","lantern"].includes(l.kind));
   pool(l.x,l.y-offset,54,.95,l.kind==="moonlamp");
   const bloom=lights.createRadialGradient(l.x,l.y-offset,1,l.x,l.y-offset,l.radius*.69);
   bloom.addColorStop(0,l.kind==="moonlamp"?"#bbffff":"#ffd776");
   bloom.addColorStop(.25,l.kind==="moonlamp"?"#36afff66":"#ff8c3266");bloom.addColorStop(1,"#00000000");
   lights.fillStyle=bloom;lights.globalAlpha=.67+flicker;lights.fillRect(l.x-l.radius,l.y-offset-l.radius,l.radius*2,l.radius*2);
  }
  if(p.zone==="Crossroads")for(const [x,y] of [[-114,-60],[-214,-250],[218,-18]])pool(x,y,175,darkness*.8);
  if(forest||marsh||p.zone==="Ridge")for(const n of w.nodes){
   if(n.zone!==p.zone||n.ready||!["mushroom","ore","reed"].includes(n.kind))continue;
   pool(n.x,n.y-15,n.kind==="ore"?59:38,darkness*.6,true)
  }
  for(const m of w.mobs)if(m.zone===p.zone){
  pool(m.x,m.y-30,65,darkness*.48,true);
  if(night&&m.species){lights.fillStyle="#ffbc64";lights.globalAlpha=.6;for(const dx of [-8,1]){lights.beginPath();lights.arc(m.x+dx,m.y-34,2,0,6.29);lights.fill()}}
  }
  if(night)for(let i=0;i<(marsh?100:34);i++){
   const angle=reduce?0:w.t*.028+i;
   const x=Math.sin(i*18+day)*880+Math.cos(angle)*12,y=Math.cos(i*31+day)*470+Math.sin(angle)*8;
   lights.globalAlpha=.65+Math.sin(angle)*.3;lights.fillStyle=marsh?"#91ffeb":"#fff89f";lights.beginPath();lights.arc(x,y,1.8,0,Math.PI*2);lights.fill();
  }
 }
 if(hour>=5&&hour<8){
  lights.globalAlpha=.07;lights.fillStyle="#fff7dc";
  for(let i=0;i<16;i++){lights.beginPath();lights.ellipse(Math.sin(i*12)*950+(reduce?0:Math.sin(w.t*.001+i)*60),Math.cos(i)*220+200,178,11,-.09,0,Math.PI*2);lights.fill()}
 }
 layer.texture.source.update();glints.texture.source.update();
 }
}
