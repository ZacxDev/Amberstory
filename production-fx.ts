import { Graphics, type Container, type Sprite } from "pixi.js";
import type { Activity } from "./production";
import type { Site } from "./world";

// Reuse the same graphics across frames, at the depth of the building they adorn.
export function workshopEffects(layer: Container) {
  const pool: Graphics[] = [];
  function begin() {
    // Only active producers allocate an effect, so the site indices can have gaps.
    pool.forEach((g) => (g.visible = false));
  }
  function paint(
    i: number,
    b: Site,
    sprite: Sprite,
    status: Activity | undefined,
    now: number,
  ) {
    const g = (pool[i] ??= layer.addChild(new Graphics()));
    g.clear();
    g.visible = true;
    g.position.copyFrom(sprite.position);
    g.zIndex = sprite.zIndex + 0.01;
    g.scale.set(b.flip ? -1 : 1, 1);
    const t = now + i * 0.37;
    const h = sprite.height;
    if (b.kind==="rack" && b.crossbar) {
      // A low, bound rail follows the diagonal of the painted rack, mirrored
      // with the structure. The timber and ties remain in reduced motion.
      const alpha=sprite.alpha;
      const beam=(dy:number,width:number,color:number)=>g.moveTo(-.38*h,(-.31+dy)*h)
        .lineTo(.38*h,(-.48+dy)*h).stroke({width:width*h,color,alpha,cap:"round"});
      beam(.01,.086,0x452417);beam(0,.056,0xb67636);beam(-.014,.013,0xffd480);
      for(const x of [-.28,.28]){
        for(const dx of [-.012,.012]){
          const y=-.395-.224*x;
          g.moveTo((x+dx-.01)*h,(y-.032)*h).lineTo((x+dx+.01)*h,(y+.035)*h)
            .stroke({width:.016*h,color:0xffda8a,alpha,cap:"round"});
        }
      }
      if(b.secondBatch?.sinew){
        for(let i=-2;i<=2;i++){
          const x=i*.06*h,y=-.395*h-.224*x;
          g.moveTo(x,y).quadraticCurveTo(x+.05*h,y+.12*h,x,y+.21*h)
            .stroke({width:.024*h,color:0xffc392,alpha});
        }
      }else if(b.secondBatch){
        g.poly([-.19*h,-.35*h,.19*h,-.44*h,.15*h,-.21*h,.05*h,-.17*h,-.12*h,-.16*h])
          .fill({color:0xdc8b3c,alpha}).stroke({width:.018*h,color:0x542b17,alpha});
      }
    }
    if (!status) return;
    const star = (x: number, y: number, r: number, alpha: number) => {
      g.poly([
        x,
        y - r,
        x + r * 0.24,
        y - r * 0.24,
        x + r * 0.85,
        y,
        x + r * 0.24,
        y + r * 0.24,
        x,
        y + r,
        x - r * 0.24,
        y + r * 0.24,
        x - r * 0.85,
        y,
        x - r * 0.24,
        y - r * 0.24,
      ]).fill({ color: 0xfff8ae, alpha });
    };
    if (b.industry && status.item === "smith") {
      const chimney = b.kind === "haft" ? 0.25 : b.kind === "kiln" ? -0.08 : 0;
      for (let n = 0; n < 5; n++) {
        const u = (t * 0.54 + n / 5) % 1;
        const x = h * chimney + Math.sin(t * 2 + u * 3) * 4 + u * u * 16;
        g.circle(x, -h * (0.9 + u * 0.44), h * (0.025 + u * 0.085)).fill({
          color: 0xe2cbb0,
          alpha: 0.28 * (1 - u) * sprite.alpha,
        });
        const v = (t * 1.3 + n * 0.2) % 1;
        g.circle(
          (n - 2) * 4 + Math.sin(v * 4 + n) * 3,
          -h * (0.21 + v * 0.27),
          1.8 - v,
        ).fill({ color: 0xffcc46, alpha: (1 - v) * sprite.alpha });
      }
      return;
    }
    if (status.state === "working" && b.kind === "rack") {
      // Drying strands hang from the sloping top rail and tighten as they cure.
      const done = status.fraction ?? 0;
      if (status.item==="driedSinew") {
        for (let strand = -2; strand <= 2; strand++) {
          const x = strand * h * .077;
          const y = -.735 * h - .25*x;
          const sway = (1 - done*.8)*Math.sin(t*2.6+strand*.45)*h*.045;
          const bottom = y + (.36 - done*.065)*h;
          g.moveTo(x,y).quadraticCurveTo(x+sway*.25,y+.2*h,x+sway,bottom)
            .stroke({width:4.5,color:0x773f2a,alpha:sprite.alpha});
          g.moveTo(x,y).quadraticCurveTo(x+sway*.25,y+.2*h,x+sway,bottom)
            .stroke({width:2.4,color:done>.6 ? 0xffe6ac : 0xffb190,alpha:sprite.alpha});
        }
        return;
      }
      // A moving glint across the stretched hide and warm rising wisps.
      g.poly([-.18*h,-.66*h,.13*h,-.74*h,.17*h,-.43*h,-.13*h,-.36*h])
        .fill({color:0x8c3d15,alpha:done*.3*sprite.alpha});
      const sweep = (t * 0.65) % 1;
      const x = -23 + sweep * 46,
        y = -h * 0.55 - x * 0.25;
      g.moveTo(x - 5, y + 15)
        .lineTo(x + 5, y - 15)
        .stroke({
          color: 0xffdf87,
          width: 8,
          alpha: Math.sin(sweep * Math.PI) * 0.35,
        });
      star(x, y, 7, Math.sin(sweep * Math.PI));
      for (let n = 0; n < 3; n++) {
        const u = (t * 0.62 + n / 3) % 1;
        const x = (n - 1) * 17 + Math.sin(t * 3 + n) * 3,
          y = -h * (0.57 + 0.43 * u) - x * 0.2;
        g.moveTo(x, y)
          .bezierCurveTo(x - 9, y - 8, x + 9, y - 10, x, y - 20)
          .stroke({
            color: 0xfff8d1,
            width: 2.6,
            alpha: 0.8 * Math.sin(u * Math.PI),
          });
      }
      return;
    }
    for (let n = 0; n < 5; n++) {
      const u = (t * 0.8 + n * 0.2) % 1,
        alpha = Math.sin(u * Math.PI);
      const side = n % 2 ? 1 : -1;
      const x = side * (8 + n * 6 + u * 10),
        y = -h * (0.46 + u * 0.48);
      if (status.state !== "working") {
        star(x, y, alpha * 7, alpha);
      } else if (b.kind === "bench") {
        const ax = side * (12 + u * 38),
          ay = -h * 0.6 - 90 * u + 105 * u * u;
        g.moveTo(ax, ay)
          .lineTo(ax + 5 * side, ay - 3)
          .stroke({ color: 0xffdc87, width: 3, alpha });
      } else if (b.kind === "farm") {
        g.ellipse(x, y, 4, 2.6).fill({
          color: n % 2 ? 0xd9fa77 : 0x9ee36a,
          alpha,
        });
        star(x - 4, y + 4, 4, alpha);
      } else if (b.kind === "market") {
        const width = 1 + 4 * Math.abs(Math.cos(t * 5 + n));
        g.ellipse(x, y, width, 6)
          .fill({ color: 0xffcd42, alpha })
          .stroke({ color: 0x945120, width: 1, alpha });
        g.ellipse(x - 1, y - 2, width * 0.4, 2).fill({
          color: 0xfff8a9,
          alpha,
        });
      } else {
        g.circle(x * 0.55, y, 3 * (1 - u) + 1).fill({
          color: n % 2 ? 0xff8726 : 0xffdd55,
          alpha,
        });
        star(x * 0.55, y, 5, alpha);
      }
    }
  }
  return { begin, paint };
}
