import {waypoint} from './navigation.mjs';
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
export function equipment(saved){return {inventory:['knife','bat'],scrap:Number.isSafeInteger(saved?.scrap)?Math.max(0,Math.min(100000,saved.scrap)):0,equipped:saved?.equipped==='bat'?'bat':'knife'}}
export function equip(p,id){if(!p.inventory?.includes(id)||p.hp<=0)return false;p.equipped=id;return true}
export function attack(world,p,id,now){
 const bat=p.equipped==='bat';if(p.hp<=0||now-p.attackedAt<(bat?850:600))return false;
 const z=world.zombies.find(z=>z.id===id&&z.hp>0);
 if(!z||Math.hypot(z.x-p.x,z.y-p.y)>(bat?80:65)||!clearPath(p.x,p.y,z.x,z.y))return false;
 p.attackedAt=now;z.hp=Math.max(0,z.hp-(bat?30:20));if(!z.hp){world.kills++;world.loot=world.loot||[];if(world.loot.length<100)world.loot.push({id:'loot-'+world.kills,x:z.x,y:z.y})}return true;
}
export function step(world,players,dt){
 const list=Array.from(players);for(const z of world.zombies){if(z.hp<=0)continue;let target=null,best=350;for(const p of list){if(p.hp<=0)continue;const d=Math.hypot(p.x-z.x,p.y-z.y);if(d<best){best=d;target=p}}
 if(!target)continue;if(best<=20&&clearPath(z.x,z.y,target.x,target.y)){target.hp=Math.max(0,target.hp-8*dt);continue}
 const [tx,ty]=waypoint(z,target),dist=Math.hypot(tx-z.x,ty-z.y);if(!dist)continue;const d=Math.min(dist,45*dt);const x=z.x+(tx-z.x)*d/dist,y=z.y+(ty-z.y)*d/dist;if(clearPath(z.x,z.y,x,y)){z.x=x;z.y=y}else{const angle=Math.atan2(target.y-z.y,target.x-z.x);for(const offset of [Math.PI/4,-Math.PI/4,Math.PI/2,-Math.PI/2,Math.PI]){const a=z.x+Math.cos(angle+offset)*45*dt,b=z.y+Math.sin(angle+offset)*45*dt;if(clearPath(z.x,z.y,a,b)){z.x=a;z.y=b;break}}}
 }
}

export function collect(world,p,id){if(p.hp<=0||typeof id!=='string')return false;const i=(world.loot||[]).findIndex(q=>q.id===id);if(i<0)return false;const q=world.loot[i];if(Math.hypot(q.x-p.x,q.y-p.y)>35||!clearPath(p.x,p.y,q.x,q.y))return false;world.loot.splice(i,1);p.scrap=Math.min(100000,(p.scrap||0)+1);return true}
