import http from 'node:http';
import pg from 'pg';
import argon2 from 'argon2';
import {createApi} from './api.mjs';
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:10});
const one=async(q,p)=>(await pool.query(q,p)).rows[0];
const db={
 createAccount:async(id,u,p)=>!!await one('INSERT INTO accounts(id,username,password_hash) VALUES($1,$2,$3) ON CONFLICT(username) DO NOTHING RETURNING id',[id,u,p]),
 account:u=>one('SELECT id,password_hash FROM accounts WHERE username=$1',[u]),
 createSession:(t,id,e)=>pool.query('INSERT INTO sessions VALUES($1,$2,$3)',[t,id,e]),
 session:(t,n)=>one('SELECT a.id,a.username FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.token_hash=$1 AND s.expires_at>$2',[t,n]),
 deleteSession:t=>pool.query('DELETE FROM sessions WHERE token_hash=$1',[t]),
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
server.listen(Number(process.env.PORT||3000),'127.0.0.1');
const cleanup=setInterval(()=>pool.query('DELETE FROM sessions WHERE expires_at<now()').catch(()=>{}),3600000);cleanup.unref();
