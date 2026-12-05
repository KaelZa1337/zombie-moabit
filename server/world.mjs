export const SIZE=4000;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function newWorld(){return {version:1,zombies:Array.from({length:6},(_,i)=>({id:'z'+i,x:1900+i*40,y:1800,hp:60})),kills:0}}
export function move(p,x,y,now){
 if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>SIZE||y>SIZE||p.hp<=0)return false;
 const dt=clamp((now-p.movedAt)/1000,0,0.5),max=220*dt+2;
 if(Math.hypot(x-p.x,y-p.y)>max)return false;
 p.x=x;p.y=y;p.movedAt=now;return true;
}
export function attack(world,p,id,now){
 if(p.hp<=0||now-p.attackedAt<600)return false;
 const z=world.zombies.find(z=>z.id===id&&z.hp>0);
 if(!z||Math.hypot(z.x-p.x,z.y-p.y)>65)return false;
 p.attackedAt=now;z.hp=Math.max(0,z.hp-20);if(!z.hp)world.kills++;return true;
}
export function step(world,players,dt){
 for(const z of world.zombies){if(z.hp<=0)continue;let target=null,best=350;for(const p of players){if(p.hp<=0)continue;const d=Math.hypot(p.x-z.x,p.y-z.y);if(d<best){best=d;target=p}}
 if(!target)continue;if(best<=20){target.hp=Math.max(0,target.hp-8*dt);continue}
 const d=Math.min(best-20,45*dt);z.x+=(target.x-z.x)*d/best;z.y+=(target.y-z.y)*d/best;
 }
}
