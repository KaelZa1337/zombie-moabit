import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newWorld,move,attack,step} from './world.mjs';
const player=()=>({x:1900,y:1800,hp:100,movedAt:1000,attackedAt:0});
test('movement rejects teleport and invalid coordinates',()=>{const p=player();assert.equal(move(p,3000,3000,1100),false);assert.equal(move(p,NaN,1800,1100),false);assert.equal(move(p,1910,1800,1100),true)});
test('server controls damage and cooldown',()=>{const w=newWorld(),p=player();assert.equal(attack(w,p,'z0',1000),true);assert.equal(w.zombies[0].hp,40);assert.equal(attack(w,p,'z0',1100),false);assert.equal(attack(w,p,'z0',1600),true);assert.equal(attack(w,p,'z0',2200),true);assert.equal(w.kills,1)});
test('zombies pursue and damage nearby players',()=>{const w=newWorld(),p=player();step(w,[p],0.1);assert.ok(p.hp<100);assert.ok(w.zombies[1].x<1940)});
