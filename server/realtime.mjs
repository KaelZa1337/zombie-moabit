import {interact,advanceWave} from './gameplay.mjs';
import {spawn,blocked} from './map.mjs';
import {newWorld,move,attack,step,equipment,equip,collect} from './world.mjs';
import {WebSocketServer,WebSocket} from 'ws';
import {createHash} from 'node:crypto';
export function attachRealtime(server,{db,origin}){
 const wss=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:false});
 const rooms=new Map(), worlds=new Map(), loading=new Map(), departed=new Map();
 const payload=p=>({version:1,x:p.x,y:p.y,hp:p.hp,equipped:p.equipped,inventory:p.inventory,scrap:p.scrap});
 async function worldFor(id){if(worlds.has(id))return worlds.get(id);if(!loading.has(id))loading.set(id,Promise.resolve(db.loadWorld(id)).then(v=>{const w=v?.version===2?v:newWorld();worlds.set(id,w);return w}).finally(()=>loading.delete(id)));return loading.get(id)}
 const reject=(s,code=403)=>{s.end('HTTP/1.1 '+code+' Forbidden\r\nConnection: close\r\n\r\n')};
 server.on('upgrade',async(req,socket,head)=>{
 socket.on('error',()=>{});socket.setTimeout(5000,()=>socket.destroy());
 try{
 const u=new URL(req.url,'http://localhost'),id=u.searchParams.get('lobby');
 if(u.pathname!=='/api/realtime'||req.headers.origin!==origin||!id||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id))return reject(socket);
 const token=/(?:^|;\s*)zm_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie||'')?.[1];
 if(!token)return reject(socket,401);
 const h=createHash('sha256').update(token).digest('hex'),a=await db.session(h,new Date());
 if(!a||!await db.canJoin(a.id,id))return reject(socket);
 if(!rooms.has(id)&&!worlds.has(id)&&worlds.size+loading.size>=100)return reject(socket,503);
 await worldFor(id);const saved=departed.get(id)?.get(a.id)||await db.loadCharacter(id,a.id);if(socket.destroyed)return;socket.setTimeout(0);
 wss.handleUpgrade(req,socket,head,ws=>join(ws,id,a,h,saved));
 }catch{socket.destroy()}
 });
 function join(ws,id,a,h,saved){
 let room=rooms.get(id);if(!room){if(rooms.size>=100){ws.close(1013,'capacity');return}room=new Map();rooms.set(id,room)}
 const old=room.get(a.id);if(!old&&room.size>=8){ws.close(1013,'capacity');return}
 const pos=saved?.version===1&&!blocked(saved.x,saved.y)?[saved.x,saved.y]:spawn();const p={...equipment(old||saved),ws,id:a.id,name:a.username,x:old?.x??pos[0],y:old?.y??pos[1],hp:old?.hp??(Number.isFinite(saved?.hp)?Math.max(0,Math.min(100,saved.hp)):100),movedAt:Date.now(),attackedAt:0,last:0,alive:true,h,seq:0};room.set(a.id,p);departed.get(id)?.delete(a.id);if(old)old.ws.close(4001,'replaced');
 ws.on('error',()=>{});ws.on('pong',()=>p.alive=true);
 ws.on('message',raw=>{if(room.get(a.id)!==p)return;const t=Date.now();if(t-p.last<50)return;p.last=t;try{const m=JSON.parse(raw.toString());if(m.t==='position'&&move(p,m.x,m.y,t))p.seq++;else if(m.t==='attack'&&typeof m.id==='string')attack(worlds.get(id),p,m.id,t);else if(m.t==='interact')interact(worlds.get(id),p,m.action);else if(m.t==='collect')collect(worlds.get(id),p,m.id);else if(m.t==='equip')equip(p,m.id);else if(m.t==='respawn'&&p.hp<=0){[p.x,p.y]=spawn();p.hp=100;p.movedAt=t;p.attackedAt=t;p.seq++}}catch{}});
 ws.on('close',()=>{if(room.get(a.id)===p){room.delete(a.id);if(!departed.has(id))departed.set(id,new Map());departed.get(id).set(p.id,payload(p))}if(!room.size)rooms.delete(id)});
 ws.send(JSON.stringify({t:'welcome',id:a.id,lobby:id}));
 }
 const tick=setInterval(()=>{for(const [id,room] of rooms){const world=worlds.get(id);step(world,room.values(),0.1);advanceWave(world,0.1);const msg=JSON.stringify({t:'snapshot',world,players:[...room.values()].map(({id,name,x,y,seq,hp,equipped,scrap,attackedAt})=>({id,name,x,y,seq,hp,equipped,scrap,attackedAt}))});for(const p of room.values())if(p.ws.readyState===WebSocket.OPEN&&p.ws.bufferedAmount<65536)p.ws.send(msg)}},100);
 let checking=false;const heartbeat=setInterval(async()=>{if(checking)return;checking=true;try{for(const [id,room] of rooms)for(const p of room.values()){if(!p.alive){p.ws.terminate();continue}try{if(!await db.session(p.h,new Date())||!await db.canJoin(p.id,id)){p.ws.close(4003,'access revoked');continue}p.alive=false;p.ws.ping()}catch{p.ws.close(1011,'authorization unavailable')}}}finally{checking=false}},15000);
 let saving=false;const persist=setInterval(async()=>{if(saving)return;saving=true;try{for(const [id,w] of worlds){try{const pending=departed.get(id),players=new Map(pending||[]);for(const p of rooms.get(id)?.values()||[])players.set(p.id,payload(p));await db.saveLobby(id,structuredClone(w),structuredClone([...players]));for(const [key,value] of pending||[])if(players.get(key)===value)pending.delete(key);if(!rooms.has(id)&&!pending?.size&&worlds.get(id)===w){worlds.delete(id);departed.delete(id)}}catch(e){if(e.code==='23503'&&!rooms.has(id))worlds.delete(id)}}}finally{saving=false}},5000);persist.unref();tick.unref();heartbeat.unref();wss.on('close',()=>{clearInterval(tick);clearInterval(heartbeat);clearInterval(persist)});return wss;
}
