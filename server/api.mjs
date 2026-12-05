import {randomBytes,randomUUID,createHash,timingSafeEqual} from 'node:crypto';
const hash=s=>createHash('sha256').update(s).digest('hex');
const eq=(a,b)=>timingSafeEqual(Buffer.from(hash(a)),Buffer.from(hash(b)));
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export function validSave(v){
 if(!obj(v)||v.format!=='zombie-moabit-save'||v.version!==1||!['solo','multi'].includes(v.mode)||!obj(v.base)||!obj(v.base.res)||!obj(v.base.b)||!Number.isSafeInteger(v.base.wave)||v.base.wave<1||!obj(v.me)||!Number.isSafeInteger(v.me.lvl)||v.me.lvl<1||!Array.isArray(v.me.inv)||!obj(v.me.eq))return false;
 let n=0;function walk(x,d){if(++n>100000||d>40)return false;if(typeof x==='number')return Number.isFinite(x);if(x&&typeof x==='object')return Object.keys(x).every(k=>!['__proto__','constructor','prototype'].includes(k)&&walk(x[k],d+1));return true}
 return walk(v,0);
}
export function createApi({db,password,origin,invite,now=()=>Date.now()}){
 if(!origin||!invite||invite.length<24)throw Error('APP_ORIGIN and strong INVITE_CODE required');
 const attempts=new Map();
 function limited(key){const t=now();for(const [k,v] of attempts)if(v.until<=t)attempts.delete(k);let v=attempts.get(key);if(!v){if(attempts.size>=10000)return true;v={n:0,until:t+60000};attempts.set(key,v)}return ++v.n>8}
 const response=(status,body,headers={})=>({status,body,headers});
 const cookie=(token,max)=>'zm_session='+token+'; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age='+max;
 return async function api({method,path,headers={},body={},ip='unknown'}){
 if(method!=='GET'&&headers.origin!==origin)return response(403,{error:'origin'});
 if(!obj(body))return response(400,{error:'body'});
 if(method==='POST'&&['/api/register','/api/login'].includes(path)){
 if(limited(ip))return response(429,{error:'rate_limit'});
 const u=typeof body.username==='string'?body.username.toLowerCase():'',p=body.password;
 if(!/^[a-z0-9_]{3,24}$/.test(u)||typeof p!=='string'||p.length<12||p.length>128)return response(400,{error:'credentials'});
 let id;
 if(path.endsWith('/register')){
 if(typeof body.invite!=='string'||body.invite.length>256||!eq(body.invite,invite))return response(403,{error:'invite'});
 id=randomUUID();const ph=await password.hash(p);
 if(!await db.createAccount(id,u,ph))return response(409,{error:'username_taken'});
 }else{
 const a=await db.account(u);
 if(!a||!await password.verify(a.password_hash,p))return response(401,{error:'credentials'});
 id=a.id;
 }
 const token=randomBytes(32).toString('hex');await db.createSession(hash(token),id,new Date(now()+7*86400000));
 return response(200,{username:u},{'Set-Cookie':cookie(token,604800)});
 }
 const token=/(?:^|;\s*)zm_session=([a-f0-9]{64})(?:;|$)/.exec(headers.cookie||'')?.[1];
 const account=token&&await db.session(hash(token),new Date(now()));
 if(!account)return response(401,{error:'unauthenticated'});
 if(method==='POST'&&path==='/api/logout'){await db.deleteSession(hash(token));return response(200,{ok:true},{'Set-Cookie':cookie('',0)})}
 if(method==='GET'&&path==='/api/me')return response(200,{username:account.username});
 if(method==='GET'&&path==='/api/saves')return response(200,{saves:await db.listSaves(account.id)});
 if(method==='GET'&&path==='/api/friends')return response(200,{friends:await db.friends(account.id)});
 if(method==='POST'&&['/api/friends/request','/api/friends/accept'].includes(path)){
 const u=body.username;if(typeof u!=='string'||!/^[a-z0-9_]{3,24}$/.test(u)||u===account.username)return response(400,{error:'username'});
 const ok=await db.friendAction(account.id,u,path.endsWith('/accept'));return response(ok?200:409,{ok});
 }
 if(method==='GET'&&path==='/api/lobbies')return response(200,{lobbies:await db.lobbies(account.id)});
 if(method==='POST'&&path==='/api/lobbies'){const id=randomUUID();await db.createLobby(id,account.id);return response(201,{id})}
 const lobby=/^\/api\/lobbies\/([0-9a-f-]{36})\/(invite|accept|leave)$/.exec(path);
 if(method==='POST'&&lobby){const [,id,action]=lobby;if(action==='invite'&&(typeof body.username!=='string'||!/^[a-z0-9_]{3,24}$/.test(body.username)))return response(400,{error:'username'});const ok=await db.lobbyAction(account.id,id,action,body.username);return response(ok?200:403,{ok})}
 const slot=/^\/api\/saves\/([a-zA-Z0-9_-]{1,48})$/.exec(path)?.[1];
 if(slot&&method==='GET'){const v=await db.getSave(account.id,slot);return v?response(200,v):response(404,{error:'not_found'})}
 if(slot&&method==='PUT'){
 if(!Number.isSafeInteger(body.revision)||body.revision<0||body.revision>=2147483647||!validSave(body.payload))return response(400,{error:'save'});
 const v=await db.putSave(account.id,slot,body.revision,body.payload);
 return v?response(200,v):response(409,{error:'revision_or_limit'});
 }
 return response(404,{error:'not_found'});
 };
}
