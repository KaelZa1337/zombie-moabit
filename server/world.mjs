import {map,clearPath,spawn,blocked} from './map.mjs';
export const SIZE=map.width;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function newWorld(){const [x,y]=spawn();const zombies=[];for(let i=0;i<360&&zombies.length<6;i+=15){const a=x+100*Math.cos(i*Math.PI/180),b=y+100*Math.sin(i*Math.PI/180);if(!blocked(a,b))zombies.push({id:'z'+zombies.length,x:a,y:b,hp:60})}return {version:2,zombies,kills:0}}
export function move(p,x,y,now){
 if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>map.width||y>map.height||p.hp<=0)return false;
 const dt=clamp((now-p.movedAt)/1000,0,0.5),max=220*dt;
 if(Math.hypot(x-p.x,y-p.y)>max||!clearPath(p.x,p.y,x,y))return false;
 p.x=x;p.y=y;p.movedAt=now;return true;
}
export function attack(world,p,id,now){
 if(p.hp<=0||now-p.attackedAt<600)return false;
 const z=world.zombies.find(z=>z.id===id&&z.hp>0);
 if(!z||Math.hypot(z.x-p.x,z.y-p.y)>65||!clearPath(p.x,p.y,z.x,z.y))return false;
 p.attackedAt=now;z.hp=Math.max(0,z.hp-20);if(!z.hp)world.kills++;return true;
}
export function step(world,players,dt){
 for(const z of world.zombies){if(z.hp<=0)continue;let target=null,best=350;for(const p of players){if(p.hp<=0)continue;const d=Math.hypot(p.x-z.x,p.y-z.y);if(d<best){best=d;target=p}}
 if(!target)continue;if(best<=20&&clearPath(z.x,z.y,target.x,target.y)){target.hp=Math.max(0,target.hp-8*dt);continue}
 const d=Math.max(0,Math.min(best-20,45*dt));const x=z.x+(target.x-z.x)*d/best,y=z.y+(target.y-z.y)*d/best;if(clearPath(z.x,z.y,x,y)){z.x=x;z.y=y}
 }
}
