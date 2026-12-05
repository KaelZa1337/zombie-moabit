import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newWorld,move,attack,step,equipment,equip,collect} from './world.mjs';
import {map,spawn,blocked,clearPath} from './map.mjs';
const player=(x,y)=>({x,y,hp:100,movedAt:1000,attackedAt:0});
test('map and safe spawn',()=>{assert.equal(map.polygons.length,404);assert.equal(blocked(...spawn()),false);assert.equal(blocked(-1,0),true);assert.ok(map.polygons.some(p=>{const x=p.filter((_,i)=>i%2===0),y=p.filter((_,i)=>i%2===1);return blocked(x.reduce((a,b)=>a+b)/x.length,y.reduce((a,b)=>a+b)/y.length)}))});
test('movement rejects teleport and invalid coordinates',()=>{const p=player(...spawn());assert.equal(move(p,3000,3000,1100),false);assert.equal(move(p,NaN,1800,1100),false);assert.equal(move(p,p.x,p.y,1100),true)});
test('server controls damage and cooldown',()=>{const w=newWorld(),z=w.zombies[0],p=player(z.x,z.y);assert.equal(attack(w,p,z.id,1000),true);assert.equal(z.hp,40);assert.equal(attack(w,p,z.id,1100),false);assert.equal(attack(w,p,z.id,1600),true);assert.equal(attack(w,p,z.id,2200),true);assert.equal(w.kills,1)});
test('zombies damage nearby players',()=>{const w=newWorld(),z=w.zombies[0],p=player(z.x,z.y);step(w,[p],0.1);assert.ok(p.hp<100)});
test('path cannot leave map',()=>{assert.equal(clearPath(...spawn(),-1,0),false)});

test('equipment is server validated and restored',()=>{const p={...player(...spawn()),...equipment({equipped:'bat'})};assert.equal(p.equipped,'bat');assert.equal(equip(p,'admin'),false);assert.equal(equip(p,'knife'),true);assert.equal(p.equipped,'knife')});
test('all zombies process a one-shot player iterator',()=>{const w=newWorld(),z=w.zombies[0],p=player(z.x,z.y);w.zombies=[{...z},{...z,id:'other'}];step(w,new Map([['p',p]]).values(),0.1);assert.ok(Math.abs(p.hp-98.4)<0.001)});

test('loot can only be collected once and within range',()=>{const w=newWorld(),z=w.zombies[0],p={...player(z.x,z.y),...equipment()};attack(w,p,z.id,1000);attack(w,p,z.id,1600);attack(w,p,z.id,2200);const q=w.loot[0];assert.equal(collect(w,{...p,x:-100},q.id),false);assert.equal(collect(w,p,q.id),true);assert.equal(collect(w,p,q.id),false);assert.equal(equipment(p).scrap,1)});

test('navigation returns collision-free route around a building',async()=>{const {route}=await import('./navigation.mjs');let found=false;for(const poly of map.polygons){const xs=poly.filter((_,i)=>i%2===0),ys=poly.filter((_,i)=>i%2===1),y=(Math.min(...ys)+Math.max(...ys))/2,a=[Math.min(...xs)-12,y],b=[Math.max(...xs)+12,y];if(blocked(...a)||blocked(...b)||clearPath(...a,...b))continue;const path=route(...a,...b);if(!path.length)continue;let prev=a;for(const p of path){assert.ok(clearPath(...prev,...p));prev=p}found=true;break}assert.ok(found)});

test('cooperative actions enforce cost, range and one-time mission rewards',async()=>{const {interact,gameplay}=await import('./gameplay.mjs');const w=newWorld(),p={...player(...spawn()),scrap:3};assert.equal(interact(w,{...p,x:-100},'upgrade'),false);assert.equal(interact(w,p,'upgrade'),true);assert.equal(p.scrap,0);assert.equal(interact(w,p,'upgrade'),false);w.kills=6;assert.equal(interact(w,p,'mission'),true);assert.equal(interact(w,p,'mission'),false);p.hp=50;assert.equal(interact(w,p,'medic'),true);assert.equal(p.hp,85);assert.equal(p.scrap,1);assert.equal(gameplay(w).baseLevel,1)});
test('waves wait and remain bounded',async()=>{const {advanceWave,gameplay}=await import('./gameplay.mjs');const w=newWorld();w.zombies.forEach(z=>z.hp=0);advanceWave(w,14);assert.equal(gameplay(w).wave,1);advanceWave(w,1);assert.equal(gameplay(w).wave,2);assert.ok(w.zombies.length>0&&w.zombies.length<=24);assert.ok(w.zombies.every(z=>!blocked(z.x,z.y)))});
