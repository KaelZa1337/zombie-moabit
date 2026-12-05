import {WebSocketServer,WebSocket} from 'ws';
import {createHash} from 'node:crypto';
export function attachRealtime(server,{db,origin}){
 const wss=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:false});
 const rooms=new Map();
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
 if(socket.destroyed)return;socket.setTimeout(0);
 wss.handleUpgrade(req,socket,head,ws=>join(ws,id,a,h));
 }catch{socket.destroy()}
 });
 function join(ws,id,a,h){
 let room=rooms.get(id);if(!room){if(rooms.size>=100){ws.close(1013,'capacity');return}room=new Map();rooms.set(id,room)}
 const old=room.get(a.id);if(!old&&room.size>=8){ws.close(1013,'capacity');return}
 const p={ws,id:a.id,name:a.username,x:old?.x??0,y:old?.y??0,last:0,alive:true,h,seq:0};room.set(a.id,p);if(old)old.ws.close(4001,'replaced');
 ws.on('error',()=>{});ws.on('pong',()=>p.alive=true);
 ws.on('message',raw=>{if(room.get(a.id)!==p)return;const t=Date.now();if(t-p.last<50)return;p.last=t;try{const m=JSON.parse(raw.toString());if(m.t!=='position'||!Number.isFinite(m.x)||!Number.isFinite(m.y)||Math.abs(m.x)>100000||Math.abs(m.y)>100000)return;p.x=m.x;p.y=m.y;p.seq++}catch{}});
 ws.on('close',()=>{if(room.get(a.id)===p)room.delete(a.id);if(!room.size)rooms.delete(id)});
 ws.send(JSON.stringify({t:'welcome',id:a.id,lobby:id}));
 }
 const tick=setInterval(()=>{for(const room of rooms.values()){const msg=JSON.stringify({t:'snapshot',players:[...room.values()].map(({id,name,x,y,seq})=>({id,name,x,y,seq}))});for(const p of room.values())if(p.ws.readyState===WebSocket.OPEN&&p.ws.bufferedAmount<65536)p.ws.send(msg)}},100);
 let checking=false;const heartbeat=setInterval(async()=>{if(checking)return;checking=true;try{for(const [id,room] of rooms)for(const p of room.values()){if(!p.alive){p.ws.terminate();continue}try{if(!await db.session(p.h,new Date())||!await db.canJoin(p.id,id)){p.ws.close(4003,'access revoked');continue}p.alive=false;p.ws.ping()}catch{p.ws.close(1011,'authorization unavailable')}}}finally{checking=false}},15000);
 tick.unref();heartbeat.unref();wss.on('close',()=>{clearInterval(tick);clearInterval(heartbeat)});return wss;
}
