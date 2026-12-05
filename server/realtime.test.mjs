import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {WebSocket} from 'ws';
import {attachRealtime} from './realtime.mjs';
import {createHash} from 'node:crypto';
test('private websocket rejects outsiders and delivers authoritative snapshots',{timeout:10000},async()=>{
 const token='a'.repeat(64),hash=createHash('sha256').update(token).digest('hex'),lobby='12345678-1234-1234-1234-123456789abc',origin='https://game.example';
 const db={session:async h=>h===hash?{id:'a',username:'alice'}:null,canJoin:async(a,l)=>a==='a'&&l===lobby,loadWorld:async()=>null,loadCharacter:async()=>null,saveWorld:async()=>{},saveCharacter:async()=>{}};
 const server=http.createServer(),wss=attachRealtime(server,{db,origin});server.listen(0,'127.0.0.1');await once(server,'listening');const url='ws://127.0.0.1:'+server.address().port+'/api/realtime?lobby='+lobby;
 let ws,bad;
 try{
 bad=new WebSocket(url,{origin});const denied=await once(bad,'error');assert.match(denied[0].message,/401/);
 ws=new WebSocket(url,{origin,headers:{Cookie:'zm_session='+token}});
 const snapshot=await new Promise((resolve,reject)=>{ws.on('error',reject);ws.on('message',raw=>{const m=JSON.parse(raw);if(m.t==='snapshot')resolve(m)})});
 assert.equal(snapshot.players[0].name,'alice');assert.equal(snapshot.world.version,2);
 const p=snapshot.players[0];ws.send(JSON.stringify({t:'position',x:999999,y:999999}));
 const [raw]=await once(ws,'message');const next=JSON.parse(raw);assert.equal(next.players[0].x,p.x);
 }finally{ws?.terminate();bad?.terminate();await new Promise(r=>wss.close(r));await new Promise(r=>server.close(r))}
});
