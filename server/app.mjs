import http from 'node:http';
import {attachRealtime} from './realtime.mjs';
import pg from 'pg';
import argon2 from 'argon2';
import {createApi} from './api.mjs';
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:10});
const one=async(q,p)=>(await pool.query(q,p)).rows[0];
const db={
 async saveLobby(l,w,players){const c=await pool.connect();try{await c.query('BEGIN');await c.query('SELECT id FROM lobbies WHERE id=$1 FOR UPDATE',[l]);await c.query('INSERT INTO lobby_worlds(lobby_id,payload) VALUES($1,$2) ON CONFLICT(lobby_id) DO UPDATE SET payload=EXCLUDED.payload,updated_at=now()',[l,w]);for(const [id,p] of players)await c.query('INSERT INTO lobby_characters(lobby_id,account_id,payload) VALUES($1,$2,$3) ON CONFLICT(lobby_id,account_id) DO UPDATE SET payload=EXCLUDED.payload,updated_at=now()',[l,id,p]);await c.query('COMMIT')}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}},

 loadCharacter:async(l,id)=>(await one('SELECT payload FROM lobby_characters WHERE lobby_id=$1 AND account_id=$2',[l,id]))?.payload,
 saveCharacter:(l,id,p)=>pool.query('INSERT INTO lobby_characters(lobby_id,account_id,payload) VALUES($1,$2,$3) ON CONFLICT(lobby_id,account_id) DO UPDATE SET payload=EXCLUDED.payload,updated_at=now()',[l,id,p]),
 loadWorld:async id=>(await one('SELECT payload FROM lobby_worlds WHERE lobby_id=$1',[id]))?.payload,
 saveWorld:(id,p)=>pool.query('INSERT INTO lobby_worlds(lobby_id,payload) VALUES($1,$2) ON CONFLICT(lobby_id) DO UPDATE SET payload=EXCLUDED.payload,updated_at=now()',[id,p]),
 canJoin:async(id,l)=>!!await one('SELECT l.id FROM lobbies l WHERE l.id=$2 AND (l.owner=$1 OR EXISTS(SELECT 1 FROM lobby_members m WHERE m.lobby_id=l.id AND m.account_id=$1 AND m.accepted))',[id,l]),
 createAccount:async(id,u,p)=>!!await one('INSERT INTO accounts(id,username,password_hash) VALUES($1,$2,$3) ON CONFLICT(username) DO NOTHING RETURNING id',[id,u,p]),
 account:u=>one('SELECT id,password_hash FROM accounts WHERE username=$1',[u]),
 createSession:(t,id,e)=>pool.query('INSERT INTO sessions VALUES($1,$2,$3)',[t,id,e]),
 session:(t,n)=>one('SELECT a.id,a.username FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.token_hash=$1 AND s.expires_at>$2',[t,n]),
 deleteSession:t=>pool.query('DELETE FROM sessions WHERE token_hash=$1',[t]),
 friends:async id=>(await pool.query('SELECT a.username,f.accepted,(f.sender=$1) AS outgoing FROM friendships f JOIN accounts a ON a.id=CASE WHEN f.sender=$1 THEN f.recipient ELSE f.sender END WHERE f.sender=$1 OR f.recipient=$1',[id])).rows,
 friendAction:async(id,u,accept)=>!!await one(accept?'UPDATE friendships SET accepted=true WHERE recipient=$1 AND sender=(SELECT id FROM accounts WHERE username=$2) RETURNING sender':'INSERT INTO friendships(sender,recipient) SELECT $1,id FROM accounts WHERE username=$2 AND id<>$1 ON CONFLICT DO NOTHING RETURNING sender',[id,u]),
 lobbies:async id=>(await pool.query('SELECT l.id,a.username AS owner,(l.owner=$1) AS owned,COALESCE(m.accepted,l.owner=$1) AS accepted FROM lobbies l JOIN accounts a ON a.id=l.owner LEFT JOIN lobby_members m ON m.lobby_id=l.id AND m.account_id=$1 WHERE l.owner=$1 OR m.account_id=$1',[id])).rows,
 createLobby:(id,owner)=>pool.query('INSERT INTO lobbies(id,owner) VALUES($1,$2)',[id,owner]),
 async lobbyAction(id,l,action,u){
 if(action==='invite')return !!await one('INSERT INTO lobby_members(lobby_id,account_id) SELECT l.id,a.id FROM lobbies l JOIN accounts a ON a.username=$3 WHERE l.id=$2 AND l.owner=$1 AND a.id<>$1 AND EXISTS(SELECT 1 FROM friendships f WHERE f.accepted AND ((f.sender=$1 AND f.recipient=a.id) OR (f.recipient=$1 AND f.sender=a.id))) ON CONFLICT DO NOTHING RETURNING lobby_id',[id,l,u]);
 if(action==='accept')return !!await one('UPDATE lobby_members SET accepted=true WHERE account_id=$1 AND lobby_id=$2 RETURNING lobby_id',[id,l]);
 if(await one('DELETE FROM lobbies WHERE owner=$1 AND id=$2 RETURNING id',[id,l]))return true;
 return !!await one('DELETE FROM lobby_members WHERE account_id=$1 AND lobby_id=$2 RETURNING lobby_id',[id,l]);
 },
 listSaves:async id=>(await pool.query('SELECT slot,revision,updated_at FROM saves WHERE account_id=$1 ORDER BY updated_at DESC',[id])).rows,
 getSave:(id,s)=>one('SELECT slot,revision,payload,updated_at FROM saves WHERE account_id=$1 AND slot=$2',[id,s]),
 async putSave(id,s,r,p){
 const c=await pool.connect();try{await c.query('BEGIN');await c.query('SELECT id FROM accounts WHERE id=$1 FOR UPDATE',[id]);let q;
 if(r===0)q=await c.query('INSERT INTO saves(account_id,slot,revision,payload) SELECT $1,$2,1,$3 WHERE (SELECT count(*) FROM saves WHERE account_id=$1)<10 ON CONFLICT DO NOTHING RETURNING slot,revision,updated_at',[id,s,p]);
 else q=await c.query('UPDATE saves SET payload=$4,revision=revision+1,updated_at=now() WHERE account_id=$1 AND slot=$2 AND revision=$3 RETURNING slot,revision,updated_at',[id,s,r,p]);
 await c.query('COMMIT');return q.rows[0];
 }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
 }
};
const api=createApi({db,password:{hash:p=>argon2.hash(p,{type:argon2.argon2id,memoryCost:65536,timeCost:3,parallelism:1}),verify:(h,p)=>argon2.verify(h,p)},origin:process.env.APP_ORIGIN,invite:process.env.INVITE_CODE});
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');res.setHeader('X-Content-Type-Options','nosniff');
 try{let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>2000000){res.writeHead(413);res.end('{"error":"size"}');return}chunks.push(chunk)}
 let body={};if(size){try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{res.writeHead(400);res.end('{"error":"json"}');return}}
 const r=await api({method:req.method,path:new URL(req.url,'http://localhost').pathname,headers:req.headers,body,ip:req.socket.remoteAddress});res.writeHead(r.status,r.headers);res.end(JSON.stringify(r.body));
 }catch{if(!res.headersSent)res.writeHead(500);res.end('{"error":"internal"}')}
});
server.requestTimeout=15000;server.headersTimeout=10000;
attachRealtime(server,{db,origin:process.env.APP_ORIGIN});
server.listen(Number(process.env.PORT||3000),'127.0.0.1');
const cleanup=setInterval(()=>pool.query('DELETE FROM sessions WHERE expires_at<now()').catch(()=>{}),3600000);cleanup.unref();
