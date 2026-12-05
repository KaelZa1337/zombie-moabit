import {spawn,clearPath,blocked} from './map.mjs';
export function gameplay(w){return w.gameplay??={wave:1,baseLevel:0,missionKills:0,nextWave:0}}
export function interact(w,p,action){if(p.hp<=0)return false;const g=gameplay(w),[x,y]=spawn();if(Math.hypot(p.x-x,p.y-y)>45||!clearPath(p.x,p.y,x,y))return false;
 if(action==='upgrade'&&g.baseLevel<5){const cost=3+g.baseLevel*2;if(!Number.isSafeInteger(p.scrap)||p.scrap<cost)return false;p.scrap-=cost;g.baseLevel++;return true}
 if(action==='mission'&&w.kills-g.missionKills>=6){g.missionKills+=6;p.scrap=Math.min(100000,(p.scrap||0)+3);return true}
 if(action==='medic'&&p.hp<100&&Number.isSafeInteger(p.scrap)&&p.scrap>=2){p.scrap-=2;p.hp=Math.min(100,p.hp+35);return true}return false}
export function advanceWave(w,dt){const g=gameplay(w);if(w.zombies.some(z=>z.hp>0)){g.nextWave=0;return}g.nextWave+=dt;if(g.nextWave<15)return;const [x,y]=spawn(),zs=[];for(let i=0;i<48&&zs.length<Math.min(24,6+g.wave*2);i++){const a=i*Math.PI/12,r=100+Math.floor(i/24)*60,u=x+r*Math.cos(a),v=y+r*Math.sin(a);if(!blocked(u,v))zs.push({id:'w'+(g.wave+1)+'z'+zs.length,x:u,y:v,hp:60})}if(zs.length){g.wave++;w.zombies=zs}g.nextWave=0}
